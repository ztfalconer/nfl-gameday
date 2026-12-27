# V3 research engine

Separate from the app and the frozen production model. Reads production's ledger, writes only to the `v3` branch.

| File | Purpose |
|---|---|
| `features.py` | pre-game features from free nflverse data (play-by-play, snaps, injuries, rosters, schedules) |
| `models.py`, `dist.py` | candidate mean models; probability distributions |
| `walk.py`, `evaluate.py` | walk-forward forecasts; scoring on identical observations with game-clustered intervals |
| `prod_export.js`, `prod_bets.js` | replays of the frozen production model and tracker, read-only |
| `market.py`, `clv.py`, `subgroups.py`, `diagnose.py`, `ablate.py`, `phase4.py`, `gamelines.py` | market comparison, corrected closing-line value, subgroup tests, error breakdown, input value, distributions, game lines |
| `leak_test.py`, `test_shadow.py` | leakage test; shadow and grading checks |
| `freeze.py`, `frozen_v3.json`, `shadow.py`, `PROTOCOL.md` | the frozen version and the prospective test |

Results of the 2026-12-27 study are in `results/`. The running comparison is `LATEST.md` on the `v3` branch.

Data: [nflverse](https://github.com/nflverse/nflverse-data), CC-BY 4.0.
