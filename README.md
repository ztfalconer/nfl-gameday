# The Falcons Nest Sportsbook: NFL & men's college basketball

Full-screen NFL scoreboard and live game stats for Fire TV (Fire OS). Personal use.

- Board: `app/src/main/assets/index.html` (also opens in any browser)
- Data: ESPN's public scoreboard/summary feed, read directly by the device. No server.
- Data: a GitHub job (`.github/workflows/data.yml`, every 2 hours) runs `tools/build-data.js` and publishes `data.json` to the `data` branch: every team's season from ESPN box scores, the upcoming slate with odds and projections, and suggested parlays. Optional repo secret `ODDS_API_KEY` (the-odds-api.com) adds sportsbook player prop lines, pulled at most once per game per ~12 hours.
- Screens: PARLAYS and LIONS SEASON chips at the start of the bottom row (≡ Menu also opens Lions season). For the featured game, ▼/▲ step through: box scores → scoring plays → all games → matchup & bets → each team's season. Back closes.
- Model: projections from season scoring with home field and recent form; every estimate is blended with the sportsbook's no-vig probability. Estimates, not guarantees.
- Remote: ◀ ▶ move along the score chips at the bottom; OK opens that game (and pins it). OK on the open game toggles pin. ▼/▲ cycle the right side: box score (Lions first in Lions games) → other team's box → all games. Unpinned, it rotates through live games every 40s; Lions games take priority.
- Every push to `main` builds the APK and publishes it to the `latest` release.

- App opens to a sport picker (`start.html`): NFL (`index.html`) or men's college basketball (`cbb.html`).
- College basketball: live board, line score, team stats, win probability, DraftKings line (via ESPN), full box scores. Shows Michigan State, Arizona State and any game with a Top 25 team; My Teams card has each team's last result and next game. ◀ ▶ + OK pick a game, ▼ box scores / games, Back returns to the picker.

## March Madness (branch `march-madness`)
- `mm.html` is the full bracket; `mm-core.js` holds its logic (no network code, tested in `tests/mm-core.test.js`).
- `start.html` shows NFL, College Basketball and Tournaments (`?tournaments=1`: CFP, bowl games, NFL Playoffs, March Madness). College Football gets its own tile from late August to early December.
- `cfp.html` is the playoff bracket; logic in `cfp-core.js`, tested on real scores in `mock/real/`. Games open in `cfb.html?cfp=YEAR&event=ID`.
- ESPN rejects date ranges (`dates=A-B`). Use a season year, or `seasontype=3&week=999&dates=YEAR` for just the football playoff.
- `mm.html?year=2026` loads last year's tournament from ESPN, to check the bracket against real data.
- Games open in `cbb.html?mm=YEAR&event=ID&date=YYYYMMDD`; Back returns to the same spot in the bracket.
- `python3 mock/shot_mm.py OUT` takes screenshots and walks the pages with a simulated remote, on made-up data (`mock/mm-feed.js`).
- `playoffs.html` is the NFL playoffs; logic in `nfl-po-core.js` (reseeding included). Before the playoffs it shows the matchups if the season ended today, from ESPN's standings. Games open in `index.html?po=YEAR&week=N&game=ID`. Check it with `python3 mock/shot_po.py OUT`.
