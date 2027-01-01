# V3 shadow report, 2027-01-01

841 forecasts recorded before kickoff, 447 graded, 5 games.
Lower Brier score is better. A difference counts only when its range excludes zero, and no promotion is considered before the sample in PROTOCOL.md.

Median delay between the production forecast and its V3 copy: 16.7 hours.

## Accuracy, all forecasts
| Category | Graded | Games | Production Brier | V3 Brier | V3 minus production (95% range) | Production calibration error | V3 calibration error | Production miss | V3 miss | V3 80% range holds |
|---|---|---|---|---|---|---|---|---|---|---|
| All | 447 | 5 | 0.2133 | 0.2118 | -0.0014 (-0.0137 to +0.0104) | 0.061 | 0.050 | | | |
| Passing yards | 28 | 5 | 0.2429 | 0.2186 | -0.0244 (-0.0520 to +0.0017) | 0.054 | 0.038 | 59.0 | 53.7 | 70% |
| Receptions | 114 | 5 | 0.2312 | 0.2281 | -0.0032 (-0.0300 to +0.0207) | 0.061 | 0.073 | 1.8 | 1.7 | 86% |
| Receiving yards | 143 | 5 | 0.2581 | 0.2592 | +0.0011 (-0.0220 to +0.0246) | 0.067 | 0.073 | 22.6 | 22.9 | 83% |
| Rushing yards | 65 | 5 | 0.2387 | 0.2324 | -0.0063 (-0.0265 to +0.0187) | 0.127 | 0.174 | 18.5 | 18.1 | 90% |
| Anytime TD | 97 | 5 | 0.1005 | 0.1072 | +0.0067 (+0.0001 to +0.0131) | 0.109 | 0.115 | | | |

## Against the sportsbook (two-sided prices, margin removed)
| Category | Graded | Market Brier | Production | V3 | V3 at 15% weight | V3 minus market (95% range) |
|---|---|---|---|---|---|---|
| All | 250 | 0.2465 | 0.2496 | 0.2485 | 0.2458 | +0.0020 (-0.0087 to +0.0112) |
| Passing yards | 18 | 0.2498 | 0.2771 | 0.2552 | 0.2504 | +0.0054 (-0.0270 to +0.0381) |
| Receptions | 74 | 0.2374 | 0.2377 | 0.2402 | 0.2367 | +0.0028 (-0.0062 to +0.0096) |
| Receiving yards | 109 | 0.2505 | 0.2596 | 0.2624 | 0.2512 | +0.0120 (-0.0013 to +0.0239) |
| Rushing yards | 49 | 0.2503 | 0.2351 | 0.2277 | 0.2459 | -0.0226 (-0.0534 to +0.0094) |

## Simulated flat bets at the recorded price (context only)
| Rule | Bets | Games | ROI (95% range) |
|---|---|---|---|
| Production 35% weight, positive EV | 96 | 5 | -1.7% (-9.0% to +9.8%) |
| V3 15% weight, positive EV | 7 | 3 | +9.4% (-100.0% to +106.0%) |
| V3 alone, positive EV | 141 | 5 | +4.4% (-6.3% to +16.0%) |

The side of each bet is the one production chose, so V3 is judged on the same bets, not on its own picks.
