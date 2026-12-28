# V3 shadow report, 2026-12-28

339 forecasts recorded before kickoff, 269 graded, 3 games.
Lower Brier score is better. A difference counts only when its range excludes zero, and no promotion is considered before the sample in PROTOCOL.md.

Median delay between the production forecast and its V3 copy: 20.4 hours.

## Accuracy, all forecasts
| Category | Graded | Games | Production Brier | V3 Brier | V3 minus production (95% range) | Production calibration error | V3 calibration error | Production miss | V3 miss | V3 80% range holds |
|---|---|---|---|---|---|---|---|---|---|---|
| All | 269 | 3 | 0.2236 | 0.2121 | -0.0115 (-0.0229 to -0.0046) | 0.087 | 0.095 | | | |
| Passing yards | 16 | 3 | 0.2346 | 0.2264 | -0.0082 (-0.0323 to +0.0227) | 0.183 | 0.178 | 43.1 | 41.6 | 83% |
| Receptions | 70 | 3 | 0.2628 | 0.2427 | -0.0201 (-0.0515 to +0.0029) | 0.112 | 0.082 | 2.0 | 1.9 | 82% |
| Receiving yards | 87 | 3 | 0.2659 | 0.2479 | -0.0180 (-0.0368 to +0.0014) | 0.141 | 0.114 | 23.5 | 23.0 | 82% |
| Rushing yards | 37 | 3 | 0.2309 | 0.2269 | -0.0039 (-0.0401 to +0.0388) | 0.264 | 0.263 | 18.5 | 17.7 | 94% |
| Anytime TD | 59 | 3 | 0.1071 | 0.1097 | +0.0026 (-0.0057 to +0.0090) | 0.110 | 0.128 | | | |

## Against the sportsbook (two-sided prices, margin removed)
| Category | Graded | Market Brier | Production | V3 | V3 at 15% weight | V3 minus market (95% range) |
|---|---|---|---|---|---|---|
| All | 147 | 0.2475 | 0.2587 | 0.2449 | 0.2461 | -0.0027 (-0.0133 to +0.0144) |
| Passing yards | 10 | 0.2499 | 0.2403 | 0.2317 | 0.2469 | -0.0182 (-0.0480 to +0.0030) |
| Receptions | 45 | 0.2416 | 0.2629 | 0.2475 | 0.2415 | +0.0059 (-0.0025 to +0.0138) |
| Receiving yards | 65 | 0.2502 | 0.2742 | 0.2530 | 0.2495 | +0.0028 (-0.0143 to +0.0177) |
| Rushing yards | 27 | 0.2501 | 0.2209 | 0.2257 | 0.2455 | -0.0244 (-0.0776 to +0.0351) |

## Simulated flat bets at the recorded price (context only)
| Rule | Bets | Games | ROI (95% range) |
|---|---|---|---|
| Production 35% weight, positive EV | 68 | 3 | -8.5% (-11.0% to -5.4%) |
| V3 15% weight, positive EV | 6 | 2 | -6.7% (-100.0% to +40.0%) |
| V3 alone, positive EV | 93 | 3 | +6.0% (-10.1% to +23.2%) |

The side of each bet is the one production chose, so V3 is judged on the same bets, not on its own picks.
