# V3 shadow report, 2026-12-29

755 forecasts recorded before kickoff, 349 graded, 4 games.
Lower Brier score is better. A difference counts only when its range excludes zero, and no promotion is considered before the sample in PROTOCOL.md.

Median delay between the production forecast and its V3 copy: 20.4 hours.

## Accuracy, all forecasts
| Category | Graded | Games | Production Brier | V3 Brier | V3 minus production (95% range) | Production calibration error | V3 calibration error | Production miss | V3 miss | V3 80% range holds |
|---|---|---|---|---|---|---|---|---|---|---|
| All | 349 | 4 | 0.2194 | 0.2127 | -0.0068 (-0.0180 to +0.0044) | 0.084 | 0.077 | | | |
| Passing yards | 22 | 4 | 0.2272 | 0.2167 | -0.0105 (-0.0275 to +0.0115) | 0.098 | 0.114 | 40.5 | 38.6 | 88% |
| Receptions | 89 | 4 | 0.2527 | 0.2382 | -0.0145 (-0.0390 to +0.0044) | 0.084 | 0.055 | 1.9 | 1.8 | 86% |
| Receiving yards | 111 | 4 | 0.2668 | 0.2581 | -0.0088 (-0.0283 to +0.0134) | 0.110 | 0.102 | 23.7 | 23.7 | 82% |
| Rushing yards | 49 | 4 | 0.2433 | 0.2361 | -0.0072 (-0.0338 to +0.0256) | 0.188 | 0.190 | 18.1 | 17.0 | 91% |
| Anytime TD | 78 | 4 | 0.0968 | 0.1030 | +0.0062 (-0.0020 to +0.0142) | 0.104 | 0.118 | | | |

## Against the sportsbook (two-sided prices, margin removed)
| Category | Graded | Market Brier | Production | V3 | V3 at 15% weight | V3 minus market (95% range) |
|---|---|---|---|---|---|---|
| All | 190 | 0.2479 | 0.2562 | 0.2475 | 0.2469 | -0.0004 (-0.0124 to +0.0112) |
| Passing yards | 14 | 0.2496 | 0.2465 | 0.2404 | 0.2480 | -0.0092 (-0.0378 to +0.0107) |
| Receptions | 57 | 0.2417 | 0.2520 | 0.2432 | 0.2409 | +0.0016 (-0.0093 to +0.0103) |
| Receiving yards | 82 | 0.2509 | 0.2703 | 0.2591 | 0.2511 | +0.0082 (-0.0054 to +0.0226) |
| Rushing yards | 37 | 0.2504 | 0.2352 | 0.2310 | 0.2466 | -0.0194 (-0.0599 to +0.0214) |

## Simulated flat bets at the recorded price (context only)
| Rule | Bets | Games | ROI (95% range) |
|---|---|---|---|
| Production 35% weight, positive EV | 76 | 4 | -6.2% (-10.2% to +4.2%) |
| V3 15% weight, positive EV | 6 | 2 | -6.7% (-100.0% to +40.0%) |
| V3 alone, positive EV | 111 | 4 | +7.2% (-6.1% to +19.9%) |

The side of each bet is the one production chose, so V3 is judged on the same bets, not on its own picks.
