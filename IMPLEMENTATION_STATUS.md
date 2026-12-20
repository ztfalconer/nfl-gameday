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
| 2 | Historical store 2021-2026 (raw trimmed summaries + derived records, correction log) | Done: `tools/history.js`, `history` branch, every 6 h; 1,698 games |
| 2 | Immutable forecast ledger + settlement | Done: `tools/ledger.js`, `ledger` branch; snapshot before kickoff (both models), settlement every 6 h with correction audit; tested |
| 2 | Walk-forward backtest (baseline / V1 / V2 / market) | Done: `tools/backtest.js`; tuning 2021-24, untouched holdout 2025-26; results in `history:backtest/` |
| 3 | V2 team ratings (opponent-adjusted weighted ridge: points, plays, pass share w/ game script; HFA estimated) | Done; HFA estimate ~1.3 pts |
| 3 | V2 player opportunity model (share x efficiency, NB counts, binomial catches/completions, compound yards, Poisson TD) | Done |
| 3 | Recency half-lives tuned (3/5/8/12) on tuning seasons only | Done: rush 3, rec 5, pass 5; team 12 weeks, ridge 6 |
| 3 | Empirical residual distributions for margin/total | Done (from tuning seasons) |
| 3 | Per-market promotion (V2 only where it beats V1 on tuning AND holdout) | Done: V2 live for totals + all player markets; V1 kept for margin/winner/spread |
| 3 | Isotonic/logistic calibration | Not started (V2 player ECE already 0.010-0.019 except pass yds 0.073) |
| 4 | Joint game simulation (`tools/lib/sim.js`): shared script via resampled real-game V2 error sets (margin, total, pass/rush attempts per team); Dirichlet workload splits with concentration estimated from game-to-game share swings; receptions <= targets; player carries/targets <= team attempts; QB pass yds = team receiving yds; TDs allocated from simulated points | Done, tested (49 tests) |
| 4 | Same-game combinations from joint simulation (count of sims where all legs hit / N, with SE) | Done: offered only at >= 20% (calibration weak below), never priced; cached per game until inputs change; 25k sims default (SIM_N 5k-50k), ~0.8 s per game on the GitHub runner |
| 4 | Simulator validation on holdout | Done: same-game pairs, sim vs independence: QB 225+ & receiver 50+ Brier 0.175 vs 0.182 (ECE 0.062 vs 0.106, n 3,250); team win & RB 60+ Brier 0.209 vs 0.214 (ECE 0.090 vs 0.121, n 1,049). Both under-forecast the <10% bucket (pred 4%, actual 13-19%). Simulated marginals ECE 0.014-0.063 |
| 5 | Scenario stress test, Why-this-projection, live reforecast, performance dashboard | Done (live tracker unvalidated by design) |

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

## Backtest results (holdout 2025-26, weeks 3+, lower is better)
| Market | baseline | V1 | V2 | market (no-vig, where recorded) |
|---|---|---|---|---|
| Rush-yd milestones Brier (n 6,804) | 0.128 | 0.202 | **0.116** (ECE 0.019) | n/a |
| Rec-yd milestones Brier (n 14,745) | 0.129 | 0.204 | **0.115** (ECE 0.010) | n/a |
| Receptions Brier (n 14,745) | 0.136 | 0.203 | **0.124** (ECE 0.015) | n/a |
| Pass-yd milestones Brier (n ~2,050) | 0.220 | 0.232 | **0.218** (ECE 0.073) | n/a |
| Anytime TD Brier (n ~6,900) | 0.163 | 0.162 | **0.152** (ECE 0.013) | n/a |
| Game total MAE (n 411) | 11.08 | 11.10 | **10.63** | 10.41 (n 264) |
| Game margin MAE (n 411) | 10.22 | **9.98** | 10.08 | 9.35 (n 263) |
| Winner Brier | 0.227 | **0.220** | 0.225 | 0.212 |
| Spread cover Brier (n 259) | - | 0.257 | 0.267 | **0.250** |
| Over/under Brier (n 264) | - | 0.284 | 0.266 | **0.250** |
Neither model beats the no-vig market on spreads/totals, so no market is "validated" and EV/value tags stay hidden.
No betting ROI is reported: historical prices are intermittent and their timing is not verified.

## Known issues / next steps
- Displayed leg percentages use the analytic V2 (validated); the same-game chance uses the simulator's own marginals (also validated). They can differ by a few points.
- Low-probability joint events are under-forecast; a calibration step for joint probabilities is a candidate improvement.
- Phase 5 screens (all new, existing screens unchanged):
  - Bet detail: matchup page → OK to choose a bet (gold focus ring) → ▲▼ move, ◀▶ sort, OK opens it, Back returns to the same bet. Shows projection, 10th–90th range, history, why-factors (change to the mean from each input) and the scenario table (game script from the joint simulation; workload ±10/20%, pace ±8% and line ±1 rerun the model). V2 yardage/reception legs only; others show their summary.
  - Live tracker: ▼ view for a live game with saved pregame V2 forecasts (`data.pregame`, kept 30h). Remaining-time projection × observed workload (shrunk) × score-script factor from the simulation. Labeled unvalidated; stale flag after 90s without an ESPN update.
  - Model performance (Parlays page ▼): ledger settlements by market and model (n, hit rate with 95% interval, Brier, MAE; ROI only on forecasts with real recorded prices; CLV not available) plus the holdout backtest table with sample sizes. Methodology is the next ▼.
- Live tracker could be backtested on play-by-play once stored quarter splits exist; until then it stays labeled as an estimate.
- Pass-yard calibration (ECE 0.073) and V2 margin need work before promotion; try isotonic calibration on tuning seasons.
- Historical player positions unavailable (usage-based groups only); red-zone/goal-line player shares need play-text parsing (not done).
- Revert to V1: set every key in `activeModel` to v1 (or delete `history:backtest/validation.json`); app code for V1 is unchanged. Full rollback: tag `model-v1-checkpoint`.


## Odds API enabled (2026-12-13, at the user's request, after the Build 34 audit)
- `ESPN_ONLY=0` in `data.yml`; key from the `ODDS_API_KEY` secret. ESPN remains the source for everything else.
- Player props: DraftKings, then FanDuel; markets pass yds, rush yds, receiving yds, receptions, anytime TD (5 credits per game).
- Budget: one fetch per game, only within 24h of kickoff, cached; no fetch when the last known balance is below 30 credits. About 80 credits per regular-season week; free plan = 500/month.
- V2 prices the book's own line when present (side the model favours, push probability on whole-number lines, vig removed only with both sides posted; anytime TD is one-sided so no fair/edge). EV is stored and written to the ledger but still not displayed (no market validated).
- Rollback: set `ESPN_ONLY: '1'` (or remove the line) in `data.yml`.


## Post-audit model fixes (2026-12-13)
- Backtest now scores the production population (players in the team's last two games; void if no box-score entry, zero if no line in the stat) as `pop:*`, and the displayed rule (highest step >= 60%, TD >= 30%) as `shown:*`. Paired game-clustered bootstrap tests are written to `results.json` (`tests`). 2026 week 15 onward is a fresh test period (`FRESH_FROM`) that no setting or model choice uses.
- Bug fix: the V2 opponent pass factor compared net passing yards allowed (after sacks) with a gross-yards league baseline, so the average defense scaled passing and receiving efficiency by about 0.93. Baselines now come from team box scores (net) on both sides. Passing ECE: tuning 0.043 -> 0.024, holdout 0.073 -> 0.037; Brier improved in both.
- Negative-binomial sizes now estimated by maximum likelihood on tuning seasons (production population incl. zero-count games): carries 4 (was 6), targets 10 (was 5), pass attempts 13 (was 25). Displayed receiving-yard legs: holdout ECE 0.025 -> 0.008.
- League rates recency-weighted (half-life 20 weeks, tuned; negligible effect). All-star games excluded from fits.
- Known residual: displayed passing legs remain under-confident on the holdout (65% shown, 73% hit). Receiving-yard point MAE +0.9% (now slightly high).


## Odds archive, grading and simulated portfolio (2026-12-14)
- Odds archive (ledger branch, `odds/odds-<season>.jsonl`, append-only, a row only when a quote changes): ESPN DraftKings game lines every data run (free); Odds API DraftKings + FanDuel game lines once per game day (3 credits); player props from both books at first snapshot (<=24h) and a closing snapshot (<=3h) when credits allow after reserving 5 per game still needing its first snapshot.
- Grading: every priced forecast in the ledger is settled from the box scores (void if no box-score entry); daily parlays with a quotable price (all legs priced, different games) are recorded and settled with void legs dropped.
- Portfolio (`tools/portfolio.js`, shown on the Bet tracker page): flat simulated $100 per bet on the first recorded price; one side per game line (the side the model favours). Strategies: every priced pick, positive model EV only, props, game lines, priced daily parlays. Reports W-L-P, P/L, ROI with 95% interval (30+ bets), max drawdown, closing-line value (no-vig close at the same line), share beating the close, points gained when the line moved.
- Free plan (500 credits/month): first prop snapshots and daily game lines come first; closing prop snapshots are skipped when credits run short, so prop CLV coverage will be partial.


## +EV investigation (2026-12-14) - tracking fixes only, no model change
- 47 of the first 64 portfolio bets showed +EV. Causes: (1) 35 were V1 benchmark forecasts (not shown in the app; V1 picks the side with the larger edge, which manufactures +EV); (2) for V2, picking the model's preferred side at a near -110 price makes about 65-71% of bets look +EV even with no edge (model-minus-market spread 0.06-0.08); observed 60-68%; (3) 11 of 16 anytime-TD bets at +500 or longer looked +EV (one-sided prices cannot be de-vigged).
- Pricing pipeline verified: V2 props are evaluated at the same book, line and over/under price pair used for the no-vig comparison.
- Portfolio now bets only the model the app serves per market; reports +EV on the raw model and on a market-adjusted probability (35% model / 65% no-vig) separately; splits anytime TD at +500; shows a selection check (expected +EV share with no edge).
- Game-line closing odds come from ESPN's post-game DraftKings close (exact, free). Book names unified (ESPN "Draft Kings" = "DraftKings").
- Credit priority: closing prop snapshots for games already carrying bets come first; new first snapshots and daily game lines use only credits left after reserving those closings.
- Model and settings frozen from here for an observation period.


## Pre-observation fixes (2026-12-14), then frozen
- Main simulated portfolio = bets with positive EV after market adjustment (35% model / 65% no-vig), two-sided lines only; anytime TDs at +500 or longer never in it. Raw-model, every-pick and TD rows remain as comparisons.
- Passing probabilities: Platt recalibration fitted on 2021-24 production-population milestones (a=0.073, b=1.026), kept because it also improved the 2025-26 holdout (Brier 0.2130 -> 0.2121, ECE 0.035 -> 0.028). Displayed passing legs on the holdout: 65.4% shown, 71.3% hit (was 65.2% / 73.4%).
- Correction to the +EV note: low anytime-TD probabilities are calibrated in the backtest (holdout 0-10% band: 7.2% predicted, 7.4% actual); long-shot TD "+EV" is more likely the books' one-sided margin than model error.

## Closing-line fix (2026-12-20, model untouched)
- Scheduled data runs were arriving ~6h apart instead of every 2h, so most games got no closing snapshot (1 of 14 props games). Added pre-kickoff runs at 16:05, 19:20, 23:15 UTC; closing window 2.5h.
- Fetched closes are now recorded durably (ledger odds/closes-<season>.jsonl).
- CLV / beat-close / moved-our-way count only bets with a real close (ESPN post-game DraftKings close for game lines, or an Odds API closing snapshot taken after the bet). Before, a bet with no later quote was compared to its own price minus vig and always scored negative. Tracker shows "n of N with a real close".

## 2026-12-20 cutover (config v2-2026-12-20a)
- Tested offline on 2026 weeks 3-14 (tools/td-test.js; 2025 as a check): sportsbook implied team total improves anytime-TD Brier 0.1787 -> 0.1770 (game-clustered 95% CI excludes 0; 2025 also improved). Opponent TD-allowed factor: no gain. TD-role share: worse. Both stay off.
- Live: TD chances use the implied team total (LIVE_TD in v2-live.js); simulations are centred on the sportsbook spread/total when one exists.
- Game lines: model totals/spreads were less accurate than the market this season (total MAE 11.1 vs 10.5; spread 9.4 vs 9.0; model right 33 of 67 when 3+ pts off the total). Main portfolio from the cutover = player props only; the pre-cutover main record is kept as its own row.
- tools/season-review.js replays the live pick logic over a season to date.
