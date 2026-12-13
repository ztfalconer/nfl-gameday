# The Falcons Nest Sportsbook: NFL board

Full-screen NFL scoreboard and live game stats for Fire TV (Fire OS). Personal use.

- Board: `app/src/main/assets/index.html` (also opens in any browser)
- Data: ESPN's public scoreboard/summary feed, read directly by the device. No server.
- Data: a GitHub job (`.github/workflows/data.yml`, every 2 hours) runs `tools/build-data.js` and publishes `data.json` to the `data` branch: every team's season from ESPN box scores, the upcoming slate with odds and projections, and suggested parlays. Optional repo secret `ODDS_API_KEY` (the-odds-api.com) adds sportsbook player prop lines, pulled at most once per game per ~12 hours.
- Screens: PARLAYS and LIONS SEASON chips at the start of the bottom row (≡ Menu also opens Lions season). For the featured game, ▼/▲ step through: box scores → all games → matchup & bets → each team's season. Back closes.
- Model: projections from season scoring with home field and recent form; every estimate is blended with the sportsbook's no-vig probability. Estimates, not guarantees.
- Remote: ◀ ▶ move along the score chips at the bottom; OK opens that game (and pins it). OK on the open game toggles pin. ▼/▲ cycle the right side: box score (Lions first in Lions games) → other team's box → all games. Unpinned, it rotates through live games every 40s; Lions games take priority.
- Every push to `main` builds the APK and publishes it to the `latest` release.
