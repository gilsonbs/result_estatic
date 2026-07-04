// DOM Elements
const dateInput = document.getElementById("match-date");
const topTournamentsList = document.getElementById("top-tournaments-list");
const countriesContainer = document.getElementById("countries-container");
const selectedLeagueTitle = document.getElementById("selected-league-title");
const matchesList = document.getElementById("matches-list");
const emptyState = document.getElementById("empty-state");
const tournamentsLoader = document.getElementById("tournaments-loader");
const matchesLoader = document.getElementById("matches-loader");

// Modal Elements
const matchModal = document.getElementById("match-modal");
const modalClose = document.getElementById("modal-close");
const modalHomeTeam = document.getElementById("modal-home-team");
const modalAwayTeam = document.getElementById("modal-away-team");
const modalHomeScore = document.getElementById("modal-home-score");
const modalAwayScore = document.getElementById("modal-away-score");
const modalMatchStatus = document.getElementById("modal-match-status");
const modalTabs = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");
const generalStatsContainer = document.getElementById("general-stats-container");
const periodBtns = document.querySelectorAll(".period-btn");
const shootersTableBody = document.getElementById("shooters-table-body");
const shootersEmptyState = document.getElementById("shooters-empty-state");
const lineupHomeTitle = document.getElementById("lineup-home-title");
const lineupAwayTitle = document.getElementById("lineup-away-title");
const lineupHomeStarters = document.getElementById("lineup-home-starters");
const lineupHomeSubs = document.getElementById("lineup-home-subs");
const lineupAwayStarters = document.getElementById("lineup-away-starters");
const lineupAwaySubs = document.getElementById("lineup-away-subs");

// Historical & Projections Elements
const historyLoader = document.getElementById("history-loader");
const historyContentWrapper = document.getElementById("history-content-wrapper");
const coincidencesList = document.getElementById("coincidences-list");
const historyHomeTitle = document.getElementById("history-home-title");
const historyAwayTitle = document.getElementById("history-away-title");
const historyHomeTbody = document.getElementById("history-home-tbody");
const historyAwayTbody = document.getElementById("history-away-tbody");

// Projections selectors
const projScore = document.getElementById("proj-score");
const projOutcome = document.getElementById("proj-outcome");
const probOver15 = document.getElementById("prob-over15");
const probOver25 = document.getElementById("prob-over25");
const probBtts = document.getElementById("prob-btts");
const projPossession = document.getElementById("proj-possession");
const projShots = document.getElementById("proj-shots");
const projCornersThrowins = document.getElementById("proj-corners-throwins");
const bettingTipsList = document.getElementById("betting-tips-list");

// Upcoming selectors
const upcomingHomeTeamName = document.getElementById("upcoming-home-team-name");
const upcomingAwayTeamName = document.getElementById("upcoming-away-team-name");
const upcomingHomeList = document.getElementById("upcoming-home-list");
const upcomingAwayList = document.getElementById("upcoming-away-list");

// Date navigator
const dateQuickNav = document.getElementById("date-quick-nav");

// State
let currentSelectedLeagueId = null;
let currentMatchId = null; // ID of the currently active match
let currentMatchDetails = null; // Holds the stats of the selected match
let currentMatchHistory = null; // Holds the historical stats of both teams
let currentPeriod = "ALL"; // 'ALL', '1ST', '2ND'

// Pagination state
let allMatchesData = [];
let displayedMatchesLimit = 10;

// Initialize
document.addEventListener("DOMContentLoaded", () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    const formattedToday = `${year}-${month}-${day}`;
    
    dateInput.value = formattedToday;
    
    // Generate horizontal quick date navigator buttons (Hoje + next 5 days)
    generateDateQuickNav();
    
    // Fetch tournaments and auto-select all matches for default date
    changeDate(formattedToday);
    
    // Event listeners
    dateInput.addEventListener("change", (e) => {
        changeDate(e.target.value);
        updateQuickNavActiveBtn(e.target.value);
    });

    const btnAllMatches = document.getElementById("btn-all-matches");
    if (btnAllMatches) {
        btnAllMatches.addEventListener("click", () => {
            selectAllMatchesOfDay(dateInput.value);
        });
    }

    const btnLoadMore = document.getElementById("btn-load-more");
    if (btnLoadMore) {
        btnLoadMore.addEventListener("click", () => {
            displayedMatchesLimit += 10;
            renderCurrentMatches(false);
        });
    }
    
    modalClose.addEventListener("click", closeModal);
    window.addEventListener("click", (e) => {
        if (e.target === matchModal) closeModal();
    });
    
    // Tab switching
    modalTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            modalTabs.forEach(t => t.classList.remove("active"));
            tabContents.forEach(c => c.classList.remove("active"));
            
            tab.classList.add("active");
            document.getElementById(tab.dataset.tab).classList.add("active");
            
            if (tab.dataset.tab === "tab-history") {
                loadMatchHistory();
            }
        });
    });
    
    // Period filter switching
    periodBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            periodBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentPeriod = btn.dataset.period;
            renderGeneralStats();
        });
    });
});

// Country code -> emoji flag helper
function ccToFlag(cc) {
    if (!cc) return "🌍";
    const code = cc.toUpperCase();
    // Special cases
    const special = {
        "ENG": "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "SCO": "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "WAL": "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
        "INT": "🌐", "INTERNATIONAL": "🌐"
    };
    if (special[code]) return special[code];
    // ISO 3166-1 alpha-2 (2-letter codes) → regional indicator emoji
    if (code.length === 2) {
        return code.split("").map(c => String.fromCodePoint(0x1F1E0 - 65 + c.charCodeAt(0))).join("");
    }
    return "🏳️";
}

// Load Scheduled Tournaments grouped by country
async function loadTournaments(date) {
    // Reset view
    topTournamentsList.innerHTML = "";
    if (countriesContainer) countriesContainer.innerHTML = "";
    matchesList.innerHTML = "";
    emptyState.classList.remove("hidden");
    selectedLeagueTitle.textContent = "Selecione uma Competição";
    currentSelectedLeagueId = null;
    
    tournamentsLoader.classList.remove("hidden");
    
    try {
        const response = await fetch(`/api/tournaments?date=${date}`);
        const data = await response.json();
        
        tournamentsLoader.classList.add("hidden");
        
        const tournaments = data.tournaments || [];
        
        if (tournaments.length === 0) {
            topTournamentsList.innerHTML = `<li class="empty-state-container" style="padding: 10px; font-size: 0.85rem;">Nenhuma competição agendada.</li>`;
            return;
        }
        
        // Helper to create a tournament list item
        function createLeagueItem(t, date) {
            const li = document.createElement("li");
            li.className = "tournament-item";
            li.dataset.id = t.id;
            li.dataset.name = t.name;
            li.innerHTML = `
                <div class="tournament-name-wrapper">
                    <span class="tournament-name" title="${t.name}">${t.name}</span>
                </div>
                <div class="tournament-meta">
                    <span class="badge-count">${t.event_count}</span>
                </div>
            `;
            li.addEventListener("click", () => {
                document.querySelectorAll(".tournament-item").forEach(item => item.classList.remove("active"));
                const btnAll = document.getElementById("btn-all-matches");
                if (btnAll) btnAll.classList.remove("active");
                li.classList.add("active");
                selectLeague(t.id, t.name, date);
            });
            return li;
        }
        
        // Top (featured) leagues
        const topLeagues = tournaments.filter(t => t.is_top);
        topLeagues.forEach(t => topTournamentsList.appendChild(createLeagueItem(t, date)));
        
        // Group non-top leagues by country
        const countryMap = {};
        tournaments.filter(t => !t.is_top).forEach(t => {
            const key = t.category_name || "Outros";
            if (!countryMap[key]) {
                countryMap[key] = { cc: t.category_cc, leagues: [] };
            }
            countryMap[key].leagues.push(t);
        });
        
        // Sort countries alphabetically
        const sortedCountries = Object.keys(countryMap).sort();
        
        sortedCountries.forEach(countryName => {
            const { cc, leagues } = countryMap[countryName];
            const flag = ccToFlag(cc);
            
            const groupDiv = document.createElement("div");
            groupDiv.className = "country-group collapsed";
            
            const header = document.createElement("div");
            header.className = "country-header";
            header.innerHTML = `
                <div class="country-name-wrapper">
                    <span class="country-flag">${flag}</span>
                    <span>${countryName}</span>
                </div>
                <span class="country-arrow">▼</span>
            `;
            header.addEventListener("click", () => {
                groupDiv.classList.toggle("collapsed");
            });
            
            const ul = document.createElement("ul");
            ul.className = "country-leagues-list tournaments-list";
            
            leagues.forEach(t => ul.appendChild(createLeagueItem(t, date)));
            
            groupDiv.appendChild(header);
            groupDiv.appendChild(ul);
            if (countriesContainer) countriesContainer.appendChild(groupDiv);
        });
        
    } catch (error) {
        console.error("Error loading tournaments:", error);
        tournamentsLoader.classList.add("hidden");
        topTournamentsList.innerHTML = `<li class="empty-state-container" style="color: var(--accent-red); padding: 10px; font-size: 0.85rem;">Falha ao carregar.</li>`;
    }
}

// Select league and load events
async function selectLeague(leagueId, leagueName, date) {
    currentSelectedLeagueId = leagueId;
    selectedLeagueTitle.textContent = leagueName;
    emptyState.classList.add("hidden");
    matchesList.innerHTML = "";
    matchesLoader.classList.remove("hidden");
    document.getElementById("pagination-container").classList.add("hidden");
    
    // Remove active class from all matches button
    const btnAllMatches = document.getElementById("btn-all-matches");
    if (btnAllMatches) btnAllMatches.classList.remove("active");
    
    document.querySelectorAll(".tournament-item").forEach(item => {
        if (item.dataset.id == leagueId) {
            item.classList.add("active");
        } else {
            item.classList.remove("active");
        }
    });
    
    try {
        const response = await fetch(`/api/tournament/${leagueId}/events?date=${date}`);
        const data = await response.json();
        
        matchesLoader.classList.add("hidden");
        
        allMatchesData = data.events || [];
        displayedMatchesLimit = 10;
        
        if (allMatchesData.length === 0) {
            emptyState.classList.remove("hidden");
            emptyState.innerHTML = `<span class="empty-state-icon">📭</span><p>Nenhuma partida encontrada para esta competição nesta data.</p>`;
            return;
        }
        
        renderCurrentMatches(true);
    } catch (error) {
        console.error("Error loading events:", error);
        matchesLoader.classList.add("hidden");
        matchesList.innerHTML = `<div class="empty-state-container" style="color: var(--accent-red);"><p>Erro ao carregar partidas desta competição.</p></div>`;
    }
}

// Select all matches of the day
async function selectAllMatchesOfDay(date) {
    currentSelectedLeagueId = "all";
    selectedLeagueTitle.textContent = "Todos os Jogos do Dia";
    emptyState.classList.add("hidden");
    matchesList.innerHTML = "";
    matchesLoader.classList.remove("hidden");
    document.getElementById("pagination-container").classList.add("hidden");
    
    const btnAllMatches = document.getElementById("btn-all-matches");
    if (btnAllMatches) btnAllMatches.classList.add("active");
    
    document.querySelectorAll(".tournament-item:not(#btn-all-matches)").forEach(item => item.classList.remove("active"));
    
    try {
        const response = await fetch(`/api/matches/day?date=${date}`);
        const data = await response.json();
        
        matchesLoader.classList.add("hidden");
        
        allMatchesData = data.events || [];
        displayedMatchesLimit = 10;
        
        if (allMatchesData.length === 0) {
            emptyState.classList.remove("hidden");
            emptyState.innerHTML = `<span class="empty-state-icon">📭</span><p>Nenhuma partida encontrada para esta data.</p>`;
            return;
        }
        
        renderCurrentMatches(true);
    } catch (error) {
        console.error("Error loading all events of day:", error);
        matchesLoader.classList.add("hidden");
        matchesList.innerHTML = `<div class="empty-state-container" style="color: var(--accent-red);"><p>Erro ao carregar os jogos do dia.</p></div>`;
    }
}

// Render the current batch of matches
function renderCurrentMatches(clearContainer = true) {
    if (clearContainer) {
        matchesList.innerHTML = "";
    }
    
    const startIndex = clearContainer ? 0 : matchesList.children.length;
    const nextBatch = allMatchesData.slice(startIndex, displayedMatchesLimit);
    
    nextBatch.forEach(match => {
        const card = document.createElement("div");
        card.className = "match-card";
        
        const timeStr = formatTimeSP(match.start_time);
        
        let homeWinnerClass = "";
        let awayWinnerClass = "";
        if (match.winner_code === 1) homeWinnerClass = "winner";
        else if (match.winner_code === 2) awayWinnerClass = "winner";
        
        let homeScoreDisplay = "-";
        let awayScoreDisplay = "-";
        if (match.status_type !== "notstarted") {
            homeScoreDisplay = match.home_score !== null ? match.home_score : "-";
            awayScoreDisplay = match.away_score !== null ? match.away_score : "-";
        }
        
        let statusText = match.status_description;
        if (statusText === "Ended") statusText = "Finalizado";
        else if (statusText === "1st half") statusText = "1º Tempo";
        else if (statusText === "2nd half") statusText = "2º Tempo";
        else if (statusText === "Halftime") statusText = "Intervalo";
        else if (statusText === "Not started") statusText = "Não Iniciado";
        
        const tournamentLabel = (currentSelectedLeagueId === "all" && match.tournament_name) 
            ? `<span style="font-size: 0.7rem; color: var(--accent-purple); display: block; margin-top: 4px; font-weight: 500;">🏆 ${match.tournament_name}</span>` 
            : "";
        
        card.innerHTML = `
            <div class="match-time-status">
                <div>
                    <span class="match-time">${timeStr}</span>
                    ${tournamentLabel}
                </div>
                <span class="status-badge ${match.status_type}">${statusText}</span>
            </div>
            <div class="match-teams">
                <div class="team-row ${homeWinnerClass}">
                    <span class="team-name">${match.home_team}</span>
                    <span class="team-score">${homeScoreDisplay}</span>
                </div>
                <div class="team-row ${awayWinnerClass}">
                    <span class="team-name">${match.away_team}</span>
                    <span class="team-score">${awayScoreDisplay}</span>
                </div>
            </div>
        `;
        
        card.addEventListener("click", () => {
            openMatchDetails(match.id, match.home_team, match.away_team, homeScoreDisplay, awayScoreDisplay, statusText, match.status_type);
        });
        
        matchesList.appendChild(card);
    });
    
    const paginationContainer = document.getElementById("pagination-container");
    if (paginationContainer) {
        if (displayedMatchesLimit < allMatchesData.length) {
            paginationContainer.classList.remove("hidden");
        } else {
            paginationContainer.classList.add("hidden");
        }
    }
}

// Coordinate loading of both leagues and all matches
async function changeDate(dateStr) {
    await loadTournaments(dateStr);
    await selectAllMatchesOfDay(dateStr);
}

// Open match details modal and load statistics
async function openMatchDetails(matchId, homeTeam, awayTeam, homeScore, awayScore, statusText, statusType) {
    currentMatchId = matchId;
    currentMatchHistory = null; // Clear previous history
    
    // Populate basic info instantly
    modalHomeTeam.textContent = homeTeam;
    modalAwayTeam.textContent = awayTeam;
    modalHomeScore.textContent = homeScore;
    modalAwayScore.textContent = awayScore;
    modalMatchStatus.textContent = statusText;
    modalMatchStatus.className = `status-badge ${statusType}`;
    
    // Clear and show loaders inside tabs
    generalStatsContainer.innerHTML = `<div class="spinner"></div><p style="text-align:center; width:100%; margin-top:10px;">Buscando estatísticas...</p>`;
    shootersTableBody.innerHTML = `<tr><td colspan="8" style="text-align:center;"><div class="spinner" style="margin:20px auto;"></div>Buscando chutes...</td></tr>`;
    lineupHomeStarters.innerHTML = "";
    lineupHomeSubs.innerHTML = "";
    lineupAwayStarters.innerHTML = "";
    lineupAwaySubs.innerHTML = "";
    
    lineupHomeTitle.textContent = homeTeam;
    lineupAwayTitle.textContent = awayTeam;
    
    // Open modal UI
    matchModal.classList.remove("hidden");
    document.body.style.overflow = "hidden"; // Prevent main page scrolling
    
    // Set default active tab
    modalTabs.forEach(t => t.classList.remove("active"));
    tabContents.forEach(c => c.classList.remove("active"));
    modalTabs[0].classList.add("active");
    tabContents[0].classList.add("active");
    
    // Set default period
    periodBtns.forEach(btn => btn.classList.remove("active"));
    periodBtns[0].classList.add("active");
    currentPeriod = "ALL";
    
    try {
        const response = await fetch(`/api/match/${matchId}/stats`);
        currentMatchDetails = await response.json();
        
        // Render stats
        renderGeneralStats();
        renderShooters();
        renderLineups();
    } catch (error) {
        console.error("Error loading match details:", error);
        generalStatsContainer.innerHTML = `<p style="text-align:center; color:var(--accent-red);">Erro ao obter estatísticas da partida.</p>`;
        shootersTableBody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--accent-red);">Erro ao obter dados dos jogadores.</td></tr>`;
    }
}

// Close Modal
function closeModal() {
    matchModal.classList.add("hidden");
    document.body.style.overflow = "auto";
}

// Parse Stat Value to Float Percentage
function parseStatValue(val) {
    if (!val) return 0;
    const strVal = String(val).replace("%", "").trim();
    if (strVal.includes("/")) {
        // e.g. "54/91 (59%)"
        const parts = strVal.split("(");
        if (parts.length > 1) {
            return parseFloat(parts[1].replace(")", "").trim());
        }
        // if no percentage in parenthesis, divide them
        const nums = strVal.split("/");
        const num1 = parseFloat(nums[0]);
        const num2 = parseFloat(nums[1]);
        return num2 > 0 ? (num1 / num2) * 100 : 0;
    }
    return parseFloat(strVal) || 0;
}

// Render General Stats (Tab 1)
function renderGeneralStats() {
    generalStatsContainer.innerHTML = "";
    if (!currentMatchDetails || !currentMatchDetails.team_stats) {
        generalStatsContainer.innerHTML = `<p style="text-align:center; color:var(--text-secondary);">Estatísticas indisponíveis para esta partida.</p>`;
        return;
    }
    
    // Find statistics for current selected period
    const periodStats = currentMatchDetails.team_stats.find(s => s.period === currentPeriod);
    
    if (!periodStats || !periodStats.groups || periodStats.groups.length === 0) {
        generalStatsContainer.innerHTML = `<p style="text-align:center; color:var(--text-secondary);">Estatísticas indisponíveis para este período.</p>`;
        return;
    }
    
    periodStats.groups.forEach(group => {
        const groupTitle = document.createElement("h4");
        groupTitle.className = "lineup-team-title";
        groupTitle.style.marginTop = "15px";
        groupTitle.textContent = group.group_name;
        generalStatsContainer.appendChild(groupTitle);
        
        group.items.forEach(item => {
            const statItem = document.createElement("div");
            statItem.className = "stat-item";
            
            // Compare values and calculate bar widths
            const homeValStr = String(item.home);
            const awayValStr = String(item.away);
            
            let homePct = 50;
            let awayPct = 50;
            
            if (homeValStr.includes("%") && awayValStr.includes("%")) {
                homePct = parseStatValue(homeValStr);
                awayPct = parseStatValue(awayValStr);
            } else {
                const homeVal = parseStatValue(homeValStr);
                const awayVal = parseStatValue(awayValStr);
                const sum = homeVal + awayVal;
                
                if (sum > 0) {
                    homePct = (homeVal / sum) * 100;
                    awayPct = (awayVal / sum) * 100;
                }
            }
            
            // Format labels for display (e.g. escanteios, faltas)
            // If the name is English, we can translate some common ones for user friendly interface
            let displayName = item.name;
            const translations = {
                "Ball possession": "Posse de bola",
                "Total shots": "Finalizações",
                "Shots on target": "Chutes no gol",
                "Shots off target": "Chutes para fora",
                "Blocked shots": "Chutes bloqueados",
                "Corner kicks": "Escanteios",
                "Fouls": "Faltas",
                "Throw-ins": "Laterais",
                "Goalkeeper saves": "Defesas de goleiro",
                "Free kicks": "Tiros livres",
                "Yellow cards": "Cartões amarelos",
                "Red cards": "Cartões vermelhos",
                "Passes": "Passes totais",
                "Accurate passes": "Passes certos",
                "Tackles": "Desarmes",
                "Clearances": "Cortes",
                "Offsides": "Impedimentos"
            };
            if (translations[displayName]) {
                displayName = translations[displayName];
            }
            
            statItem.innerHTML = `
                <div class="stat-labels">
                    <span class="stat-num-val home-num">${item.home}</span>
                    <span class="stat-name">${displayName}</span>
                    <span class="stat-num-val away-num">${item.away}</span>
                </div>
                <div class="stat-bar-container">
                    <div class="stat-bar-home" style="width: ${homePct}%"></div>
                    <div class="stat-bar-away" style="width: ${awayPct}%"></div>
                </div>
            `;
            
            generalStatsContainer.appendChild(statItem);
        });
    });
}

// Render Shooters List (Tab 2)
function renderShooters() {
    shootersTableBody.innerHTML = "";
    
    if (!currentMatchDetails || !currentMatchDetails.shooting_players || currentMatchDetails.shooting_players.length === 0) {
        shootersEmptyState.classList.remove("hidden");
        document.querySelector(".shooters-table").classList.add("hidden");
        return;
    }
    
    shootersEmptyState.classList.add("hidden");
    document.querySelector(".shooters-table").classList.remove("hidden");
    
    currentMatchDetails.shooting_players.forEach(p => {
        const tr = document.createElement("tr");
        
        // Rating color
        const rating = parseFloat(p.rating) || 0.0;
        let ratingClass = "rating-low";
        if (rating >= 7.0) ratingClass = "rating-high";
        else if (rating >= 6.0) ratingClass = "rating-medium";
        
        const ratingDisplay = rating > 0 ? rating.toFixed(1) : "-";
        const teamText = p.team === "home" ? "Mandante" : "Visitante";
        const teamClass = p.team === "home" ? "color: var(--accent-purple);" : "color: var(--accent-cyan);";
        
        tr.innerHTML = `
            <td><strong>${p.name}</strong></td>
            <td style="${teamClass} font-weight: 500;">${teamText}</td>
            <td class="txt-center">${p.total_shots}</td>
            <td class="txt-center">${p.on_target}</td>
            <td class="txt-center">${p.off_target}</td>
            <td class="txt-center">${p.blocked}</td>
            <td class="txt-center" style="color: var(--accent-green); font-weight: 700;">${p.goals > 0 ? p.goals : 0}</td>
            <td class="txt-center">
                <span class="rating-badge ${ratingClass}">${ratingDisplay}</span>
            </td>
        `;
        
        shootersTableBody.appendChild(tr);
    });
}

// Render Lineups (Tab 3)
function renderLineups() {
    lineupHomeStarters.innerHTML = "";
    lineupHomeSubs.innerHTML = "";
    lineupAwayStarters.innerHTML = "";
    lineupAwaySubs.innerHTML = "";
    
    if (!currentMatchDetails || !currentMatchDetails.lineups) {
        lineupHomeStarters.innerHTML = `<li>Escalação indisponível</li>`;
        lineupAwayStarters.innerHTML = `<li>Escalação indisponível</li>`;
        return;
    }
    
    const translatePos = (pos) => {
        const dict = { "G": "GOL", "D": "DEF", "M": "MEI", "F": "ATA" };
        return dict[pos] || pos || "-";
    };
    
    ["home", "away"].forEach(team => {
        const players = currentMatchDetails.lineups[team] || [];
        const startersContainer = team === "home" ? lineupHomeStarters : lineupAwayStarters;
        const subsContainer = team === "home" ? lineupHomeSubs : lineupAwaySubs;
        
        if (players.length === 0) {
            startersContainer.innerHTML = `<li>Sem dados</li>`;
            return;
        }
        
        players.forEach(p => {
            const li = document.createElement("li");
            li.className = "player-list-item";
            
            const rating = parseFloat(p.rating) || 0.0;
            let ratingBadge = "";
            
            if (rating > 0) {
                let ratingClass = "rating-low";
                if (rating >= 7.0) ratingClass = "rating-high";
                else if (rating >= 6.0) ratingClass = "rating-medium";
                ratingBadge = `<span class="rating-badge ${ratingClass}">${rating.toFixed(1)}</span>`;
            } else {
                ratingBadge = `<span class="rating-badge" style="background: rgba(255,255,255,0.05); color: var(--text-secondary);">-</span>`;
            }
            
            li.innerHTML = `
                <div class="player-details-left">
                    <span class="player-number">${p.shirt_number || ""}</span>
                    <span class="player-name-main">${p.name}</span>
                    <span class="player-position">${translatePos(p.position)}</span>
                </div>
                <div class="player-details-right">
                    ${ratingBadge}
                </div>
            `;
            
            if (p.substitute) {
                subsContainer.appendChild(li);
            } else {
                startersContainer.appendChild(li);
            }
        });
        
        // If subs list is empty
        if (subsContainer.children.length === 0) {
            subsContainer.innerHTML = `<li style="font-size:0.85rem; color:var(--text-secondary); text-align:center; padding: 10px 0;">Nenhum reserva listado.</li>`;
        }
    });
}

// Load historical data of the active match
async function loadMatchHistory() {
    if (currentMatchHistory) {
        renderMatchHistory();
        return;
    }
    
    historyLoader.classList.remove("hidden");
    historyContentWrapper.classList.add("hidden");
    
    try {
        const response = await fetch(`/api/match/${currentMatchId}/history`);
        if (response.status === 200) {
            currentMatchHistory = await response.json();
            historyLoader.classList.add("hidden");
            historyContentWrapper.classList.remove("hidden");
            renderMatchHistory();
        } else {
            throw new Error("Falha ao obter histórico do servidor");
        }
    } catch (error) {
        console.error("Error loading match history:", error);
        historyLoader.innerHTML = `<span class="empty-state-icon" style="color: var(--accent-red);">⚠️</span><p style="color: var(--accent-red); margin-top: 10px;">Erro ao cruzar estatísticas e médias históricas.</p>`;
    }
}

// Get stat value of today's match for comparison
function getTodayStatValue(team, statName) {
    if (!currentMatchDetails) return 0;
    
    if (statName === "goals") {
        const scoreStr = team === "home" ? modalHomeScore.textContent : modalAwayScore.textContent;
        const score = parseInt(scoreStr);
        return isNaN(score) ? 0 : score;
    }
    
    if (!currentMatchDetails.team_stats) return 0;
    const allStats = currentMatchDetails.team_stats.find(s => s.period === "ALL");
    if (!allStats) return 0;
    
    for (const group of allStats.groups) {
        for (const item of group.items) {
            if (item.name === statName) {
                return parseStatValue(team === "home" ? item.home : item.away);
            }
        }
    }
    return 0;
}

// Render historical tables, projections and upcoming games (Tab 4)
function renderMatchHistory() {
    if (!currentMatchHistory) return;
    
    // Render Projections
    const proj = currentMatchHistory.projections || {};
    projScore.textContent = proj.score || "0 - 0";
    projOutcome.textContent = proj.outcome || "Equilíbrio";
    
    probOver15.textContent = `${proj.over_1_5_prob || 0}%`;
    probOver25.textContent = `${proj.over_2_5_prob || 0}%`;
    probBtts.textContent = `${proj.btts_prob || 0}%`;
    
    projPossession.textContent = `${proj.home_possession || 50}% - ${proj.away_possession || 50}%`;
    projShots.textContent = `${proj.home_shots || 0} - ${proj.away_shots || 0} / ${proj.home_shots_on_target || 0} - ${proj.away_shots_on_target || 0}`;
    projCornersThrowins.textContent = `${proj.home_corners || 0} - ${proj.away_corners || 0} / ${proj.home_throw_ins || 0} - ${proj.away_throw_ins || 0}`;
    
    // Render Betting suggestions list
    bettingTipsList.innerHTML = "";
    const tips = proj.betting_tips || [];
    if (tips.length === 0) {
        bettingTipsList.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 15px;">Sem sugestões recomendadas para esta partida.</p>`;
    } else {
        tips.forEach(t => {
            const card = document.createElement("div");
            card.className = "betting-tip-card";
            
            let confClass = "media";
            if (t.confidence.toLowerCase() === "alta") confClass = "alta";
            else if (t.confidence.toLowerCase() === "média/alta" || t.confidence.toLowerCase() === "media/alta") confClass = "media-alta";
            
            card.innerHTML = `
                <div class="tip-header">
                    <span>${t.market}</span>
                    <span class="tip-confidence ${confClass}">${t.confidence}</span>
                </div>
                <div class="tip-selection">${t.selection}</div>
                <div class="tip-justification">${t.justification}</div>
            `;
            bettingTipsList.appendChild(card);
        });
    }
    
    // Render Team names in upcoming section
    upcomingHomeTeamName.textContent = currentMatchHistory.home.team_name;
    upcomingAwayTeamName.textContent = currentMatchHistory.away.team_name;
    
    // Render upcoming list
    ["home", "away"].forEach(teamKey => {
        const list = teamKey === "home" ? upcomingHomeList : upcomingAwayList;
        list.innerHTML = "";
        const nextMatches = currentMatchHistory[teamKey].next_matches || [];
        if (nextMatches.length === 0) {
            list.innerHTML = `<li style="font-size:0.8rem; color:var(--text-secondary); text-align:center; padding:10px 0; background:rgba(255,255,255,0.01); border: 1px solid var(--border-color); border-radius:10px;">Nenhum jogo agendado</li>`;
        } else {
            nextMatches.forEach(nm => {
                const li = document.createElement("li");
                li.className = "upcoming-item";
                const location = nm.is_home ? "(C)" : "(F)";
                li.innerHTML = `
                    <span class="upcoming-opp"><strong>${nm.opponent}</strong> <span style="font-size:0.75rem; font-weight:normal; opacity:0.7;">${location}</span></span>
                    <span class="upcoming-date"><strong>${nm.date}</strong><br><small style="opacity:0.8;">${nm.time}</small></span>
                `;
                list.appendChild(li);
            });
        }
    });

    historyHomeTitle.textContent = currentMatchHistory.home.team_name;
    historyAwayTitle.textContent = currentMatchHistory.away.team_name;
    
    ["home", "away"].forEach(teamKey => {
        const teamData = currentMatchHistory[teamKey];
        const tbody = teamKey === "home" ? historyHomeTbody : historyAwayTbody;
        tbody.innerHTML = "";
        
        const matches = teamData.matches || [];
        
        matches.forEach(m => {
            const tr = document.createElement("tr");
            const opponentText = m.is_home ? `${m.opponent} (C)` : `${m.opponent} (F)`;
            
            // Check if score exists
            const scoreParts = m.score.split("-");
            let isWinner = false;
            if (scoreParts.length > 1) {
                const targetScore = parseFloat(scoreParts[0].trim());
                const opponentScore = parseFloat(scoreParts[1].trim());
                isWinner = targetScore > opponentScore;
            }
            
            const scoreColor = isWinner ? "color: var(--accent-green); font-weight: 700;" : "color: var(--text-secondary);";
            
            tr.innerHTML = `
                <td><strong>${opponentText}</strong><br><small style="color: var(--text-secondary);">${m.date}</small></td>
                <td class="txt-center" style="${scoreColor}">${m.score}</td>
                <td class="txt-center">${m.possession.toFixed(0)}%</td>
                <td class="txt-center">${m.shots.toFixed(0)}</td>
                <td class="txt-center">${m.shots_on_target.toFixed(0)}</td>
                <td class="txt-center">${m.corners.toFixed(0)}</td>
                <td class="txt-center">${m.fouls.toFixed(0)}</td>
                <td class="txt-center">${m.throw_ins.toFixed(0)}</td>
            `;
            tbody.appendChild(tr);
        });
        
        // Add averages row
        const avg = teamData.averages || {};
        const avgTr = document.createElement("tr");
        avgTr.className = "row-average";
        avgTr.innerHTML = `
            <td>MÉDIA (Últimos ${matches.length})</td>
            <td class="txt-center">-</td>
            <td class="txt-center">${(avg.possession || 0).toFixed(1)}%</td>
            <td class="txt-center">${(avg.shots || 0).toFixed(1)}</td>
            <td class="txt-center">${(avg.shots_on_target || 0).toFixed(1)}</td>
            <td class="txt-center">${(avg.corners || 0).toFixed(1)}</td>
            <td class="txt-center">${(avg.fouls || 0).toFixed(1)}</td>
            <td class="txt-center">${(avg.throw_ins || 0).toFixed(1)}</td>
        `;
        tbody.appendChild(avgTr);
    });
    
    renderCoincidences();
}

// Render Coincidences (Today vs Recent Averages)
function renderCoincidences() {
    coincidencesList.innerHTML = "";
    
    if (!currentMatchDetails || !currentMatchDetails.team_stats) {
        coincidencesList.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 10px;">Sem estatísticas da partida atual para cruzar médias.</p>`;
        return;
    }
    
    const categories = [
        { key: "goals", name: "Gols", sofascore_name: "goals" },
        { key: "possession", name: "Posse de Bola (%)", sofascore_name: "Ball possession" },
        { key: "shots", name: "Finalizações", sofascore_name: "Total shots" },
        { key: "shots_on_target", name: "Chutes no gol", sofascore_name: "Shots on target" },
        { key: "corners", name: "Escanteios", sofascore_name: "Corner kicks" },
        { key: "fouls", name: "Faltas", sofascore_name: "Fouls" },
        { key: "throw_ins", name: "Laterais", sofascore_name: "Throw-ins" }
    ];
    
    let coincidencesFound = 0;
    
    ["home", "away"].forEach(teamKey => {
        const teamData = currentMatchHistory[teamKey];
        const teamName = teamData.team_name;
        const avgs = teamData.averages || {};
        
        categories.forEach(cat => {
            const avgVal = avgs[cat.key] || 0;
            if (avgVal === 0) return;
            
            const todayVal = getTodayStatValue(teamKey, cat.sofascore_name);
            const diff = todayVal - avgVal;
            
            let isSignificant = false;
            if (cat.key === "goals" && Math.abs(diff) >= 1.0) isSignificant = true;
            else if (cat.key === "possession" && Math.abs(diff) >= 3.0) isSignificant = true;
            else if (cat.key === "shots" && Math.abs(diff) >= 1.5) isSignificant = true;
            else if (cat.key === "shots_on_target" && Math.abs(diff) >= 1.0) isSignificant = true;
            else if (cat.key === "corners" && Math.abs(diff) >= 1.0) isSignificant = true;
            else if (cat.key === "fouls" && Math.abs(diff) >= 2.0) isSignificant = true;
            else if (cat.key === "throw_ins" && Math.abs(diff) >= 2.0) isSignificant = true;
            
            if (isSignificant) {
                coincidencesFound++;
                const card = document.createElement("div");
                
                let diffText = "";
                let classType = "";
                let textClass = "";
                
                if (diff > 0) {
                    diffText = `+${diff.toFixed(1)} acima`;
                    classType = "above-avg";
                    textClass = "text-above";
                } else {
                    diffText = `${diff.toFixed(1)} abaixo`;
                    classType = "below-avg";
                    textClass = "text-below";
                }
                
                card.className = `coincidence-card ${classType}`;
                
                const teamClass = teamKey === "home" ? "home-color" : "away-color";
                
                card.innerHTML = `
                    <span class="coincidence-label">${cat.name}</span>
                    <span class="coincidence-team ${teamClass}">${teamName}</span>
                    <span class="coincidence-comparison">
                        Hoje: <strong>${todayVal.toFixed(0)}${cat.key === "possession" ? "%" : ""}</strong><br>
                        <span class="${textClass}">${diffText}</span> da média (${avgVal.toFixed(1)})
                    </span>
                `;
                
                coincidencesList.appendChild(card);
            }
        });
    });
    
    if (coincidencesFound === 0) {
        coincidencesList.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 15px;">O desempenho das duas equipes hoje está muito próximo de suas médias recentes. Nenhuma discrepância significativa encontrada.</p>`;
    }
}

// Generate horizontal date selector (Hoje + next 5 days)
function generateDateQuickNav() {
    dateQuickNav.innerHTML = "";
    const today = new Date();
    const daysOfWeek = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    
    for (let i = 0; i < 6; i++) {
        const nextDate = new Date();
        nextDate.setDate(today.getDate() + i);
        
        const year = nextDate.getFullYear();
        const month = String(nextDate.getMonth() + 1).padStart(2, "0");
        const day = String(nextDate.getDate()).padStart(2, "0");
        const dateStr = `${year}-${month}-${day}`;
        
        const btn = document.createElement("button");
        btn.className = "date-nav-btn" + (i === 0 ? " active" : "");
        btn.dataset.date = dateStr;
        
        let label = "";
        if (i === 0) {
            label = "Hoje";
        } else if (i === 1) {
            label = "Amanhã";
        } else {
            label = daysOfWeek[nextDate.getDay()];
        }
        
        btn.innerHTML = `
            <span class="day-name">${label}</span>
            <strong>${day}/${month}</strong>
        `;
        
        btn.addEventListener("click", () => {
            dateQuickNav.querySelectorAll(".date-nav-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            dateInput.value = dateStr;
            loadTournaments(dateStr);
        });
        
        dateQuickNav.appendChild(btn);
    }
}

// Update the active state in date quick nav when input changes
function updateQuickNavActiveBtn(selectedDate) {
    const buttons = dateQuickNav.querySelectorAll(".date-nav-btn");
    buttons.forEach(btn => {
        if (btn.dataset.date === selectedDate) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
    });
}

// Format Unix timestamp to date and time string in America/Sao_Paulo timezone
function formatTimeSP(timestamp) {
    if (!timestamp) return "-/- -:-";
    const dateObj = new Date(timestamp * 1000);
    try {
        const formatterDate = new Intl.DateTimeFormat("pt-BR", {
            timeZone: "America/Sao_Paulo",
            day: "2-digit",
            month: "2-digit"
        });
        const formatterTime = new Intl.DateTimeFormat("pt-BR", {
            timeZone: "America/Sao_Paulo",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        });
        return `${formatterDate.format(dateObj)} - ${formatterTime.format(dateObj)}`;
    } catch (e) {
        const day = String(dateObj.getDate()).padStart(2, "0");
        const month = String(dateObj.getMonth() + 1).padStart(2, "0");
        const hours = String(dateObj.getHours()).padStart(2, "0");
        const minutes = String(dateObj.getMinutes()).padStart(2, "0");
        return `${day}/${month} - ${hours}:${minutes}`;
    }
}
