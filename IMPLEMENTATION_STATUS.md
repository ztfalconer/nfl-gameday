# Model V2 implementation status

Source spec: "NFL prediction engine V2" (user prompt, 2026-12-13) plus the UI preservation requirement:
existing screens must look identical; new features go in optional detail screens in the same style.

Rollback point: git tag `model-v1-checkpoint` (state before any V2 work).

## Phase status
| Phase | Item | Status |
|---|---|---|
| 1 | Audit existing math | Done (see "V1 audit findings") |
| 1 | Correct odds/EV/vig math (`odds.js`) | Done, tested |
| 1 | Remove invented prices (-110 default, 0.93 TD factor) | Done, tested |
| 1 | Separate milestones (no price) from priced markets | Done (`kind: market | milestone`) |
| 1 | Replace p+edge ranking with sort options | Done (`prob`, `ev`, `disagree`, `uncertainty`; OK cycles on matchup page) |
| 1 | Remove "Safest" label; no multiplied same-game prices | Done; same-game combinations removed until Phase 4 |
| 1 | EV shown only for validated markets | Done (`validation.json` -> `validatedMarkets`; empty until backtests validate a market) |
| 1 | Automated tests | Done: `tests/odds.test.js`, `tests/core-v1.test.js` (26 passing); run on every push and before every data run |
| 2 | Historical store (current + 5 prior seasons) | Not started |
| 2 | Immutable forecast ledger + settlement | Not started |
| 2 | Walk-forward backtest (V1 / baseline / V2) | Not started |
| 3 | V2 team ratings, player opportunity model, recency weights, distributions, calibration | Not started |
| 4 | Joint simulation, same-game probabilities, uncertainty | Not started |
| 5 | Scenario stress test, Why-this-projection, live reforecast, performance dashboard | Not started |

## Architecture
- TV app: Android WebView shell + bundled HTML/JS (`app/src/main/assets`). Reads ESPN live endpoints directly and `data.json` from the `data` branch.
- Data job: `.github/workflows/data.yml` every 2 h runs `tools/build-data.js` (Node 20) and publishes `data.json`, `cache.json`, `status.json` to the `data` branch.
- Shared code (TV + job): `odds.js` (betting math), `core.js` (V1 model + market layer).
- ESPN-only: `ESPN_ONLY` defaults on; the optional Odds API path stays in code but is disabled.

## V1 audit findings (pre-fix)
1. Missing spread/total prices were replaced with -110 (invented price). Fixed: missing prices stay missing; legs without a real price are not offered as bets.
2. Anytime-TD "fair" probability used implied x 0.93 (no basis). Fixed: one-sided prices get no vig-free probability.
3. "Value" flag used model > fair, not EV, and with invented prices. Fixed: EV = p_win(d-1) - p_loss from real prices; shown only for validated markets.
4. Ranking used p + edge (mixes units). Replaced by separate sort options.
5. Pushes on whole-number lines ignored. Fixed for spreads/totals (normal approximation in V1) and props (from samples).
6. Same-game parlay chance multiplied correlated legs. Removed until joint simulation exists.
7. Parlay "book odds" multiplied prices even when legs were missing prices. Fixed: only when every leg is priced and from different games.
Kept as V1 benchmark (documented, not "fixed"): 0.35/0.45 market blend, SD 13.5/10.5, HFA 1.6, shrink G/(G+4), 60/40 season/last-5 blend, 40-92% milestone caps.

## ESPN data availability matrix (audit job `tools/audit-espn.js`, branch `audit`, 2026-12-13)
Seasons sampled: 2021, 2023, 2025, 2026 (week 5 completed games) + one upcoming 2026 game.

| Field | Status | Where |
|---|---|---|
| Points scored/allowed, quarter scores | Available all seasons | scoreboard competitors, linescores |
| Total yards, passing/rushing yards | Available all seasons | summary boxscore.teams |
| Pass completions/attempts (`completionAttempts`), rush attempts | Available all seasons | boxscore.teams |
| Offensive plays (`totalOffensivePlays`), yards per play | Available all seasons | boxscore.teams |
| Drives (`totalDrives`) -> points per possession | Available all seasons | boxscore.teams |
| 3rd and 4th down efficiency | Available all seasons | boxscore.teams |
| Turnovers, fumbles lost, interceptions | Available all seasons | boxscore.teams |
| Sacks allowed (`sacksYardsLost`); sacks generated = opponent's | Available all seasons | boxscore.teams |
| Time of possession, penalties | Available all seasons | boxscore.teams |
| Red-zone attempts/conversions (`redZoneAttempts`) | Available all seasons | boxscore.teams |
| Touchdowns / field goals | Derivable: scoringPlays + kicking box | summary |
| Home/away, opponent history, schedule, rest days | Derivable from dates and schedule | scoreboard |
| Current game status, live situation | Available | scoreboard / summary |
| Current spread, total, moneyline + prices | Available for upcoming games (DraftKings via ESPN pickcenter) | summary.pickcenter |
| Historical lines | Intermittent: 2021 (consensus) and 2026 present; 2023/2025 samples missing; timing (open/close) not reliably flagged | summary.pickcenter |
| Player passing/rushing/receiving incl. targets, longest | Available all seasons | boxscore.players |
| Player participation | Partial: listed in box = recorded a stat; not listed = no recorded stat (cannot distinguish inactive vs played without stats) | boxscore.players |
| Injury designations | Available at game time (status, date) | summary.injuries |
| Player position | Not in historical box scores; current roster and injury entries only | /teams/{id}/roster |
| Depth chart | Current only | /teams/{id}/depthcharts |
| Play-by-play (type, down/distance text, field position, clock, score) | Available all seasons | summary.drives.previous[].plays |
| Player-level red-zone/goal-line touches | Only by parsing play text (not implemented; not claimed) | drives |
| EPA, snap %, routes, pressure rate | Unavailable (not calculated) | - |
| ESPN FPI predictor | Upcoming games only (`predictor`) | summary |

## Known issues / next steps
- Phase 2 next: ingest 2021-2026 into a `history` branch (raw summaries trimmed + derived records separate), forecast ledger, settlement, walk-forward backtest.
