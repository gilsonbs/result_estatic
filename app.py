import os
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from curl_cffi import requests
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo

TZ_SP = ZoneInfo("America/Sao_Paulo")

app = FastAPI(title="Resultados e Estatísticas de Futebol")

# Cache em memória simples para evitar requisições repetidas
# Chave: URL, Valor: (timestamp_criacao, dados_json)
CACHE = {}
CACHE_TTL_LIVE = 30  # segundos para dados de hoje ou jogos ao vivo
CACHE_TTL_HISTORICAL = 86400  # 24 horas para datas passadas/jogos finalizados

def fetch_json(url: str, cache_ttl: int = CACHE_TTL_LIVE) -> dict:
    now = datetime.now().timestamp()
    if url in CACHE:
        cached_time, cached_data = CACHE[url]
        if now - cached_time < cache_ttl:
            return cached_data

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
        "Accept-Language": "en-US,en;q=0.9,pt-BR;q=0.8,pt;q=0.7",
        "Origin": "https://www.sofascore.com",
        "Referer": "https://www.sofascore.com/"
    }
    
    try:
        response = requests.get(url, headers=headers, impersonate="chrome110", timeout=10)
        if response.status_code == 200:
            data = response.json()
            CACHE[url] = (now, data)
            return data
        else:
            print(f"Error requesting {url}: Status {response.status_code}")
            return None
    except Exception as e:
        print(f"Exception requesting {url}: {e}")
        return None

# Busca a lista de IDs de ligas principais (default-unique-tournaments)
def get_top_tournament_ids() -> list:
    url = "https://api.sofascore.com/api/v1/config/default-unique-tournaments/BR/football"
    data = fetch_json(url, cache_ttl=86400) # cache de 24h
    if data and "uniqueTournaments" in data:
        return [ut.get("id") for ut in data["uniqueTournaments"]]
    return []

@app.get("/api/tournaments")
def get_tournaments(date: str):
    """
    Retorna as ligas programadas para a data informada (YYYY-MM-DD)
    e sinaliza quais são as ligas principais (is_top = True).
    """
    try:
        datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Formato de data inválido. Use YYYY-MM-DD.")
    
    is_today = date == datetime.now(TZ_SP).strftime("%Y-%m-%d")
    ttl = CACHE_TTL_LIVE if is_today else CACHE_TTL_HISTORICAL

    url = f"https://api.sofascore.com/api/v1/sport/football/scheduled-tournaments/{date}/page/1"
    data = fetch_json(url, cache_ttl=ttl)
    
    if not data or "scheduled" not in data:
        return {"tournaments": []}
    
    top_ids = get_top_tournament_ids()
    result = []
    
    for item in data.get("scheduled", []):
        tournament = item.get("tournament", {})
        unique_t = tournament.get("uniqueTournament", {})
        
        ut_id = unique_t.get("id") or tournament.get("id")
        name = unique_t.get("name") or tournament.get("name")
        category = tournament.get("category", {})
        category_name = category.get("name", "Outros")
        category_flag = category.get("flag")  # e.g. "brazil", "canada", "international"
        
        if not ut_id:
            continue
            
        result.append({
            "id": ut_id,
            "name": name,
            "category_name": category_name,
            "category_flag": category_flag,
            "event_count": item.get("timezoneEventCount", 0),
            "is_top": ut_id in top_ids or tournament.get("id") in top_ids
        })
        
    result.sort(key=lambda x: (not x["is_top"], x["category_name"] or "", x["name"] or ""))
    
    return {"tournaments": result}

@app.get("/api/tournament/{ut_id}/events")
def get_tournament_events(ut_id: int, date: str):
    """
    Busca os jogos da liga específica para a data informada.
    """
    is_today = date == datetime.now(TZ_SP).strftime("%Y-%m-%d")
    ttl = CACHE_TTL_LIVE if is_today else CACHE_TTL_HISTORICAL
    
    url = f"https://api.sofascore.com/api/v1/unique-tournament/{ut_id}/scheduled-events/{date}"
    data = fetch_json(url, cache_ttl=ttl)
    
    if not data or "events" not in data:
        url_fallback = f"https://api.sofascore.com/api/v1/tournament/{ut_id}/scheduled-events/{date}"
        data = fetch_json(url_fallback, cache_ttl=ttl)
        
    if not data or "events" not in data:
        return {"events": []}
        
    events = []
    for e in data.get("events", []):
        status = e.get("status", {})
        home_score = e.get("homeScore", {})
        away_score = e.get("awayScore", {})
        
        events.append({
            "id": e.get("id"),
            "home_team": e.get("homeTeam", {}).get("name"),
            "home_team_id": e.get("homeTeam", {}).get("id"),
            "away_team": e.get("awayTeam", {}).get("name"),
            "away_team_id": e.get("awayTeam", {}).get("id"),
            "home_score": home_score.get("current"),
            "away_score": away_score.get("current"),
            "status_description": status.get("description"),
            "status_type": status.get("type"),
            "start_time": e.get("startTimestamp"),
            "winner_code": e.get("winnerCode")
        })
        
    return {"events": events}

@app.get("/api/match/{match_id}/stats")
def get_match_stats(match_id: int):
    """
    Retorna as estatísticas gerais da partida e estatísticas individuais dos jogadores.
    """
    info_url = f"https://api.sofascore.com/api/v1/event/{match_id}"
    match_info = fetch_json(info_url, cache_ttl=CACHE_TTL_LIVE)
    
    is_live = True
    if match_info and "event" in match_info:
        status_type = match_info["event"].get("status", {}).get("type")
        if status_type == "finished":
            is_live = False
            
    ttl = CACHE_TTL_LIVE if is_live else CACHE_TTL_HISTORICAL
    
    stats_url = f"https://api.sofascore.com/api/v1/event/{match_id}/statistics"
    stats_data = fetch_json(stats_url, cache_ttl=ttl)
    
    lineups_url = f"https://api.sofascore.com/api/v1/event/{match_id}/lineups"
    lineups_data = fetch_json(lineups_url, cache_ttl=ttl)
    
    team_stats = []
    if stats_data and "statistics" in stats_data:
        for group in stats_data.get("statistics", []):
            period = group.get("period")
            period_groups = []
            for item in group.get("groups", []):
                group_name = item.get("groupName")
                items = []
                for subitem in item.get("statisticsItems", []):
                    items.append({
                        "name": subitem.get("name"),
                        "home": subitem.get("home"),
                        "away": subitem.get("away"),
                        "compare_type": subitem.get("compareType")
                    })
                period_groups.append({
                    "group_name": group_name,
                    "items": items
                })
            team_stats.append({
                "period": period,
                "groups": period_groups
            })
            
    shooting_players = []
    lineups = {"home": [], "away": []}
    
    if lineups_data and "error" not in lineups_data:
        for team_key in ["home", "away"]:
            team_data = lineups_data.get(team_key, {})
            players_list = team_data.get("players", [])
            
            for p in players_list:
                player_info = p.get("player", {})
                player_stats = p.get("statistics", {})
                
                player_name = player_info.get("name")
                player_id = player_info.get("id")
                rating = player_stats.get("rating")
                position = player_info.get("position")
                shirt_number = p.get("shirtNumber")
                substitute = p.get("substitute", False)
                
                player_obj = {
                    "id": player_id,
                    "name": player_name,
                    "rating": rating,
                    "position": position,
                    "shirt_number": shirt_number,
                    "substitute": substitute
                }
                lineups[team_key].append(player_obj)
                
                total_shots = player_stats.get("totalShots", 0)
                shots_on_target = player_stats.get("onTargetScoringAttempt", 0)
                shots_off_target = player_stats.get("offTargetScoringAttempt", 0)
                blocked_shots = player_stats.get("blockedScoringAttempt", 0)
                goals = player_stats.get("goals", 0)
                
                if total_shots > 0 or (shots_on_target + shots_off_target + blocked_shots) > 0:
                    shooting_players.append({
                        "name": player_name,
                        "team": "home" if team_key == "home" else "away",
                        "total_shots": total_shots or (shots_on_target + shots_off_target + blocked_shots),
                        "on_target": shots_on_target,
                        "off_target": shots_off_target,
                        "blocked": blocked_shots,
                        "goals": goals,
                        "rating": rating
                    })
                    
        # Ordena chutadores por quantidade total de chutes (decrescente) e gols (decrescente)
        shooting_players.sort(key=lambda x: (x["total_shots"], x["goals"]), reverse=True)

    return {
        "home_team": match_info.get("event", {}).get("homeTeam", {}).get("name") if match_info else "Home",
        "away_team": match_info.get("event", {}).get("awayTeam", {}).get("name") if match_info else "Away",
        "team_stats": team_stats,
        "shooting_players": shooting_players,
        "lineups": lineups
    }

def extract_stat_value(stats_json, target_period, stat_name, is_home):
    if not stats_json or "statistics" not in stats_json:
        return None
    for group in stats_json.get("statistics", []):
        if group.get("period") == target_period:
            for g in group.get("groups", []):
                for item in g.get("statisticsItems", []):
                    if item.get("name") == stat_name:
                        val = item.get("home") if is_home else item.get("away")
                        return val
    return None

def parse_value(val):
    if val is None:
        return 0.0
    str_val = str(val).replace("%", "").strip()
    if "(" in str_val:
        parts = str_val.split("(")
        if len(parts) > 1:
            try:
                return float(parts[1].replace(")", "").replace("%", "").strip())
            except:
                pass
    if "/" in str_val:
        parts = str_val.split("/")
        try:
            return float(parts[0])
        except:
            return 0.0
    try:
        return float(str_val)
    except:
        return 0.0

@app.get("/api/match/{match_id}/history")
def get_match_history(match_id: int):
    """
    Retorna o histórico dos últimos 5 jogos, os próximos compromissos,
    médias gerais (ataque e defesa) e projeções estatísticas/placar.
    """
    info_url = f"https://api.sofascore.com/api/v1/event/{match_id}"
    match_info = fetch_json(info_url, cache_ttl=CACHE_TTL_LIVE)
    
    if not match_info or "event" not in match_info:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
        
    event = match_info["event"]
    home_team = event.get("homeTeam", {})
    away_team = event.get("awayTeam", {})
    
    home_id = home_team.get("id")
    away_id = away_team.get("id")
    home_name = home_team.get("name")
    away_name = away_team.get("name")
    
    if not home_id or not away_id:
        raise HTTPException(status_code=400, detail="IDs das equipes não encontrados")

    result = {}
    
    for team_key, team_id, team_name in [("home", home_id, home_name), ("away", away_id, away_name)]:
        # 1. Buscar ÚLTIMOS jogos
        team_url = f"https://api.sofascore.com/api/v1/team/{team_id}/events/last/0"
        team_data = fetch_json(team_url, cache_ttl=CACHE_TTL_HISTORICAL)
        
        past_events = []
        if team_data and "events" in team_data:
            for pe in reversed(team_data["events"]):
                if pe.get("id") == match_id:
                    continue
                status_type = pe.get("status", {}).get("type")
                if status_type == "finished":
                    past_events.append(pe)
                if len(past_events) >= 5:
                    break
        
        # 2. Buscar PRÓXIMOS jogos (Seguro contra 404)
        next_url = f"https://api.sofascore.com/api/v1/team/{team_id}/events/next/0"
        next_data = fetch_json(next_url, cache_ttl=CACHE_TTL_LIVE)
        
        next_matches = []
        if next_data and "events" in next_data:
            for ne in next_data["events"]:
                status_type = ne.get("status", {}).get("type")
                if status_type == "notstarted":
                    is_home_next = ne.get("homeTeam", {}).get("id") == team_id
                    opponent_name = ne.get("awayTeam", {}).get("name") if is_home_next else ne.get("homeTeam", {}).get("name")
                    opponent_id = ne.get("awayTeam", {}).get("id") if is_home_next else ne.get("homeTeam", {}).get("id")
                    
                    ne_date_obj = datetime.fromtimestamp(ne.get("startTimestamp", 0), tz=TZ_SP)
                    
                    next_matches.append({
                        "opponent": opponent_name,
                        "opponent_id": opponent_id,
                        "is_home": is_home_next,
                        "date": ne_date_obj.strftime("%d/%m/%Y"),
                        "time": ne_date_obj.strftime("%H:%M")
                    })
                if len(next_matches) >= 3:
                    break
                    
        def fetch_past_match_stats(pe):
            pe_id = pe.get("id")
            stats_url = f"https://api.sofascore.com/api/v1/event/{pe_id}/statistics"
            stats_data = fetch_json(stats_url, cache_ttl=CACHE_TTL_HISTORICAL)
            
            is_home_past = pe.get("homeTeam", {}).get("id") == team_id
            opponent_name = pe.get("awayTeam", {}).get("name") if is_home_past else pe.get("homeTeam", {}).get("name")
            
            target_score = pe.get("homeScore", {}).get("current") if is_home_past else pe.get("awayScore", {}).get("current")
            opponent_score = pe.get("awayScore", {}).get("current") if is_home_past else pe.get("homeScore", {}).get("current")
            
            # Gols
            goals = float(target_score) if target_score is not None else 0.0
            goals_conceded = float(opponent_score) if opponent_score is not None else 0.0
            
            # Posse
            possession = parse_value(extract_stat_value(stats_data, "ALL", "Ball possession", is_home_past))
            possession_conceded = 100.0 - possession
            
            # Chutes
            shots = parse_value(extract_stat_value(stats_data, "ALL", "Total shots", is_home_past))
            shots_conceded = parse_value(extract_stat_value(stats_data, "ALL", "Total shots", not is_home_past))
            
            # Chutes no gol
            shots_on_target = parse_value(extract_stat_value(stats_data, "ALL", "Shots on target", is_home_past))
            shots_on_target_conceded = parse_value(extract_stat_value(stats_data, "ALL", "Shots on target", not is_home_past))
            
            # Escanteios
            corners = parse_value(extract_stat_value(stats_data, "ALL", "Corner kicks", is_home_past))
            corners_conceded = parse_value(extract_stat_value(stats_data, "ALL", "Corner kicks", not is_home_past))
            
            # Faltas
            fouls = parse_value(extract_stat_value(stats_data, "ALL", "Fouls", is_home_past))
            fouls_conceded = parse_value(extract_stat_value(stats_data, "ALL", "Fouls", not is_home_past))
            
            # Laterais
            throw_ins = parse_value(extract_stat_value(stats_data, "ALL", "Throw-ins", is_home_past))
            throw_ins_conceded = parse_value(extract_stat_value(stats_data, "ALL", "Throw-ins", not is_home_past))
            
            pe_date = datetime.fromtimestamp(pe.get("startTimestamp", 0), tz=TZ_SP).strftime("%d/%m/%Y")
            
            return {
                "id": pe_id,
                "date": pe_date,
                "opponent": opponent_name,
                "is_home": is_home_past,
                "score": f"{target_score} - {opponent_score}",
                "goals": goals,
                "goals_conceded": goals_conceded,
                "possession": possession,
                "possession_conceded": possession_conceded,
                "shots": shots,
                "shots_conceded": shots_conceded,
                "shots_on_target": shots_on_target,
                "shots_on_target_conceded": shots_on_target_conceded,
                "corners": corners,
                "corners_conceded": corners_conceded,
                "fouls": fouls,
                "fouls_conceded": fouls_conceded,
                "throw_ins": throw_ins,
                "throw_ins_conceded": throw_ins_conceded
            }
            
        matches_stats = []
        if past_events:
            with ThreadPoolExecutor(max_workers=5) as executor:
                matches_stats = list(executor.map(fetch_past_match_stats, past_events))
                
        averages = {
            "goals": 0.0,
            "goals_conceded": 0.0,
            "possession": 0.0,
            "possession_conceded": 0.0,
            "shots": 0.0,
            "shots_conceded": 0.0,
            "shots_on_target": 0.0,
            "shots_on_target_conceded": 0.0,
            "corners": 0.0,
            "corners_conceded": 0.0,
            "fouls": 0.0,
            "fouls_conceded": 0.0,
            "throw_ins": 0.0,
            "throw_ins_conceded": 0.0
        }
        
        n_matches = len(matches_stats)
        if n_matches > 0:
            for m in matches_stats:
                for k in averages:
                    averages[k] += m.get(k, 0.0)
                
            for k in averages:
                averages[k] = round(averages[k] / n_matches, 2)
                
        result[team_key] = {
            "team_name": team_name,
            "matches": matches_stats,
            "averages": averages,
            "next_matches": next_matches
        }
        
    # 3. Calcular Projeções e Probabilidades
    home_avg = result["home"]["averages"]
    away_avg = result["away"]["averages"]
    
    proj_home_goals = round((home_avg["goals"] + away_avg["goals_conceded"]) / 2, 2)
    proj_away_goals = round((away_avg["goals"] + home_avg["goals_conceded"]) / 2, 2)
    
    home_matches = result["home"]["matches"]
    away_matches = result["away"]["matches"]
    total_past_matches = len(home_matches) + len(away_matches)
    
    over_1_5_count = 0
    over_2_5_count = 0
    btts_count = 0
    
    for m in home_matches + away_matches:
        tot_goals = m["goals"] + m["goals_conceded"]
        if tot_goals > 1.5:
            over_1_5_count += 1
        if tot_goals > 2.5:
            over_2_5_count += 1
        if m["goals"] > 0 and m["goals_conceded"] > 0:
            btts_count += 1
            
    over_1_5_pct = round((over_1_5_count / total_past_matches) * 100) if total_past_matches > 0 else 0
    over_2_5_pct = round((over_2_5_count / total_past_matches) * 100) if total_past_matches > 0 else 0
    btts_pct = round((btts_count / total_past_matches) * 100) if total_past_matches > 0 else 0
    
    diff_goals = proj_home_goals - proj_away_goals
    if diff_goals >= 0.25:
        outcome = f"Favoritismo: {home_name} (Mandante)"
    elif diff_goals <= -0.25:
        outcome = f"Favoritismo: {away_name} (Visitante)"
    else:
        outcome = "Equilíbrio / Tendência de Empate"
        
    home_corners_proj = round((home_avg["corners"] + away_avg["corners_conceded"]) / 2, 1)
    away_corners_proj = round((away_avg["corners"] + home_avg["corners_conceded"]) / 2, 1)
    home_shots_proj = round((home_avg["shots"] + away_avg["shots_conceded"]) / 2, 1)
    away_shots_proj = round((away_avg["shots"] + home_avg["shots_conceded"]) / 2, 1)

    betting_tips = []
    
    # 1. Palpite Vencedor
    if diff_goals >= 0.5:
        betting_tips.append({
            "market": "Vencedor do Encontro",
            "selection": f"Empate Anula Aposta: {home_name}",
            "confidence": "Média/Alta",
            "justification": f"{home_name} apresenta melhor índice ofensivo/defensivo cruzado ({proj_home_goals:.1f} vs {proj_away_goals:.1f} gols projetados)."
        })
    elif diff_goals <= -0.5:
        betting_tips.append({
            "market": "Vencedor do Encontro",
            "selection": f"Empate Anula Aposta: {away_name}",
            "confidence": "Média/Alta",
            "justification": f"{away_name} apresenta melhor índice ofensivo/defensivo cruzado ({proj_away_goals:.1f} vs {proj_home_goals:.1f} gols projetados)."
        })
    else:
        betting_tips.append({
            "market": "Dupla Chance",
            "selection": f"{home_name} ou Empate" if diff_goals >= 0 else f"Empate ou {away_name}",
            "confidence": "Alta",
            "justification": "Equilíbrio acentuado projetado pelo algoritmo. Cenário favorável para dupla chance."
        })

    # 2. Palpite de Gols
    if over_2_5_pct >= 60:
        betting_tips.append({
            "market": "Total de Gols",
            "selection": "Mais de 2.5 Gols",
            "confidence": "Alta",
            "justification": f"Frequência combinada de {over_2_5_pct}% de Over 2.5 Gols nas últimas 10 partidas das equipes."
        })
    elif over_1_5_pct >= 70:
        betting_tips.append({
            "market": "Total de Gols",
            "selection": "Mais de 1.5 Gols",
            "confidence": "Alta",
            "justification": f"Ocorrência de 2 ou mais gols em {over_1_5_pct}% das partidas recentes das duas equipes."
        })
    elif over_2_5_pct <= 30:
        betting_tips.append({
            "market": "Total de Gols",
            "selection": "Menos de 2.5 Gols",
            "confidence": "Alta",
            "justification": f"Histórico recente de partidas truncadas ({100 - over_2_5_pct}% de Under 2.5) e baixa projeção de gols combinada."
        })

    # 3. Palpite de Ambas Marcam
    if btts_pct >= 60:
        betting_tips.append({
            "market": "Ambas as Equipes Marcam",
            "selection": "Sim",
            "confidence": "Média/Alta",
            "justification": f"Histórico de gols em ambas as traves em {btts_pct}% dos jogos recentes das equipes."
        })
    elif btts_pct <= 30:
        betting_tips.append({
            "market": "Ambas as Equipes Marcam",
            "selection": "Não",
            "confidence": "Alta",
            "justification": f"Frequência muito baixa ({btts_pct}%) de ambas as equipes marcando nas últimas exibições."
        })

    # 4. Palpite de Escanteios
    tot_corners_proj = home_corners_proj + away_corners_proj
    if tot_corners_proj >= 9.5:
        betting_tips.append({
            "market": "Total de Escanteios",
            "selection": "Mais de 9.5 Cantos",
            "confidence": "Média",
            "justification": f"Alto índice projetado de escanteios combinados ({tot_corners_proj:.1f} cantos) entre o ataque e defesa das equipes."
        })
    elif tot_corners_proj <= 7.5:
        betting_tips.append({
            "market": "Total de Escanteios",
            "selection": "Menos de 8.5 Cantos",
            "confidence": "Média",
            "justification": f"Baixa expectativa de bola aérea, com projeção combinada de apenas {tot_corners_proj:.1f} escanteios."
        })

    projections = {
        "score": f"{round(proj_home_goals)} - {round(proj_away_goals)}",
        "raw_score": f"{proj_home_goals} - {proj_away_goals}",
        "home_goals": proj_home_goals,
        "away_goals": proj_away_goals,
        "outcome": outcome,
        
        "home_possession": round((home_avg["possession"] + away_avg["possession_conceded"]) / 2, 1),
        "away_possession": round((away_avg["possession"] + home_avg["possession_conceded"]) / 2, 1),
        
        "home_shots": home_shots_proj,
        "away_shots": away_shots_proj,
        
        "home_shots_on_target": round((home_avg["shots_on_target"] + away_avg["shots_on_target_conceded"]) / 2, 1),
        "away_shots_on_target": round((away_avg["shots_on_target"] + home_avg["shots_on_target_conceded"]) / 2, 1),
        
        "home_corners": home_corners_proj,
        "away_corners": away_corners_proj,
        
        "home_fouls": round((home_avg["fouls"] + away_avg["fouls_conceded"]) / 2, 1),
        "away_fouls": round((away_avg["fouls"] + home_avg["fouls_conceded"]) / 2, 1),
        
        "home_throw_ins": round((home_avg["throw_ins"] + away_avg["throw_ins_conceded"]) / 2, 1),
        "away_throw_ins": round((away_avg["throw_ins"] + home_avg["throw_ins_conceded"]) / 2, 1),
        
        "over_1_5_prob": over_1_5_pct,
        "over_2_5_prob": over_2_5_pct,
        "btts_prob": btts_pct,
        "betting_tips": betting_tips
    }
    
    result["projections"] = projections
    return result

@app.get("/api/matches/day")
def get_all_matches_of_day(date: str):
    """
    Retorna todos os jogos de futebol do dia compilando dos torneios agendados daquela data.
    As requisições de torneios são paralelizadas com ThreadPoolExecutor.
    """
    try:
        datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Formato de data inválido. Use YYYY-MM-DD.")

    is_today = date == datetime.now(TZ_SP).strftime("%Y-%m-%d")
    ttl = CACHE_TTL_LIVE if is_today else CACHE_TTL_HISTORICAL

    tournaments_url = f"https://api.sofascore.com/api/v1/sport/football/scheduled-tournaments/{date}/page/1"
    data = fetch_json(tournaments_url, cache_ttl=ttl)
    
    if not data or "scheduled" not in data:
        return {"events": []}
        
    ut_ids = []
    for item in data.get("scheduled", []):
        tournament = item.get("tournament", {})
        unique_t = tournament.get("uniqueTournament", {})
        ut_id = unique_t.get("id") or tournament.get("id")
        if ut_id:
            ut_ids.append(ut_id)

    all_events = []

    def fetch_events_for_tournament(ut_id):
        url = f"https://api.sofascore.com/api/v1/unique-tournament/{ut_id}/scheduled-events/{date}"
        t_data = fetch_json(url, cache_ttl=ttl)
        if not t_data or "events" not in t_data:
            url_fallback = f"https://api.sofascore.com/api/v1/tournament/{ut_id}/scheduled-events/{date}"
            t_data = fetch_json(url_fallback, cache_ttl=ttl)
        
        events_list = []
        if t_data and "events" in t_data:
            for e in t_data.get("events", []):
                status = e.get("status", {})
                home_score = e.get("homeScore", {})
                away_score = e.get("awayScore", {})
                events_list.append({
                    "id": e.get("id"),
                    "home_team": e.get("homeTeam", {}).get("name"),
                    "home_team_id": e.get("homeTeam", {}).get("id"),
                    "away_team": e.get("awayTeam", {}).get("name"),
                    "away_team_id": e.get("awayTeam", {}).get("id"),
                    "home_score": home_score.get("current"),
                    "away_score": away_score.get("current"),
                    "status_description": status.get("description"),
                    "status_type": status.get("type"),
                    "start_time": e.get("startTimestamp"),
                    "winner_code": e.get("winnerCode"),
                    "tournament_name": e.get("tournament", {}).get("name")
                })
        return events_list

    if ut_ids:
        with ThreadPoolExecutor(max_workers=15) as executor:
            results = executor.map(fetch_events_for_tournament, ut_ids)
            for r in results:
                all_events.extend(r)

    # Ordenar por data/horário de início de forma crescente
    all_events.sort(key=lambda x: x.get("start_time", 0))
    
    return {"events": all_events}

@app.get("/")
def read_root():
    return FileResponse("static/index.html")

# Configuração de arquivos estáticos
static_dir = os.path.join(os.path.dirname(__file__), "static")
if not os.path.exists(static_dir):
    os.makedirs(static_dir)

app.mount("/static", StaticFiles(directory="static"), name="static")

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
