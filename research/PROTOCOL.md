# V3 shadow test protocol (fixed 2026-12-27, before any V3 forecast was graded)

**What is compared.** Every player forecast the frozen production model writes to its ledger is copied by V3 before kickoff: same player, statistic, line, side, book and price. Both timestamps are stored. Files are append-only and the job refuses to save if an old line changed.

**V3.0.** Settings, stacking weights and outcome distributions are frozen in `frozen_v3.json` (hash checked on every run). Only the mean models refit on new games. Any other change is a new version with its own record.

**Development data.** Every game through 2026 week 16 that was already played on 2026-12-27 is development data, including production's old "holdout". Only forecasts in the `v3` branch count as confirmation.

**Grading.** Took an offensive snap with no box-score line = zero. No snap = void. Applied to both models.

**Primary measure.** Difference in Brier score, production minus V3, game-clustered 95% interval. Secondary: calibration error, typical miss, interval coverage, and the same difference against the vig-free market. ROI is context only.

**V3 may be proposed as production's replacement in a category only when all hold:**
1. 60+ games and 300+ graded forecasts in that category.
2. The 95% interval of the Brier difference against production excludes zero in V3's favor.
3. V3's calibration error is no worse than production's.
4. Zac approves it.

**A category may be called a betting edge only when all hold:**
1. 150+ games.
2. V3 (or its pre-set 15% market blend) beats the vig-free market's Brier score with a 99% interval excluding zero. Five categories are tested, so 95% is not enough.
3. The fair closing price shows positive value after the sportsbook margin, same line or converted.

Short-term profit never counts as evidence. Subgroups are exploratory and never promoted from this record alone.
