import requests

def test_tournament_category():
    url = "http://127.0.0.1:8000/api/tournaments?date=2026-06-29"
    try:
        # We need to see what Sofascore actually returns for tournament categories in raw data.
        # Let's call the raw sofascore API directly:
        raw_url = "https://api.sofascore.com/api/v1/sport/football/scheduled-tournaments/2026-06-29/page/1"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "*/*",
            "Origin": "https://www.sofascore.com",
            "Referer": "https://www.sofascore.com/"
        }
        res = requests.get(raw_url, headers=headers, timeout=20)
        print("Status:", res.status_code)
        if res.status_code == 200:
            data = res.json()
            scheduled = data.get("scheduled", [])
            if scheduled:
                print("First scheduled tournament category details:")
                t = scheduled[0].get("tournament", {})
                print(f"Tournament: {t.get('name')}")
                cat = t.get("category", {})
                print("Category details:", cat)
                # Let's print uniqueTournament too
                ut = t.get("uniqueTournament", {})
                print("Unique Tournament details:", ut)
        else:
            print("Failed:", res.text[:200])
    except Exception as e:
        print("Error:", e)

if __name__ == "__main__":
    test_tournament_category()
