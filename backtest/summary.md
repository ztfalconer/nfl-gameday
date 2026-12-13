# Walk-forward backtest

Generated 2026-12-13T23:04:45.345Z. Seasons 2021, 2022, 2023, 2024, 2025, 2026; tuning < 2025 <= holdout. Weeks 3+ of the regular season. Lower is better for every column.

## tuning

| metric | model | n | MAE | RMSE | Brier | log loss | ECE |
|---|---|---|---|---|---|---|---|
| anytimeTD | baseline | 16501 | – | – | 0.1590 | 0.4918 | 0.068 |
| anytimeTD | v1 | 16501 | – | – | 0.1586 | 0.4907 | 0.061 |
| cover | v1 | 472 | – | – | 0.2650 | 0.7242 | 0.102 |
| cover | market | 472 | – | – | 0.2500 | 0.6931 | 0.031 |
| margin | baseline | 959 | 10.61 | 13.59 | – | – | – |
| margin | v1 | 959 | 10.48 | 13.34 | – | – | – |
| margin | market | 479 | 9.73 | 12.56 | – | – | – |
| over | v1 | 474 | – | – | 0.2792 | 0.7561 | 0.154 |
| over | market | 474 | – | – | 0.2498 | 0.6927 | 0.038 |
| passYds | baseline | 5112 | – | – | 0.2146 | 0.6200 | 0.048 |
| passYds | v1 | 5112 | – | – | 0.2304 | 0.6550 | 0.113 |
| passYds:value | baseline | 1704 | 65.76 | 83.50 | – | – | – |
| rec | baseline | 35760 | – | – | 0.1400 | 0.4424 | 0.060 |
| rec | v1 | 35760 | – | – | 0.2046 | 0.6012 | 0.223 |
| rec:value | baseline | 11920 | 1.47 | 1.95 | – | – | – |
| recYds | baseline | 35760 | – | – | 0.1282 | 0.4142 | 0.076 |
| recYds | v1 | 35760 | – | – | 0.2042 | 0.6012 | 0.262 |
| recYds:value | baseline | 11920 | 20.13 | 27.62 | – | – | – |
| rushYds | baseline | 16857 | – | – | 0.1262 | 0.4083 | 0.071 |
| rushYds | v1 | 16857 | – | – | 0.2030 | 0.5985 | 0.256 |
| rushYds:value | baseline | 5619 | 19.29 | 27.30 | – | – | – |
| total | baseline | 959 | 10.78 | 13.74 | – | – | – |
| total | v1 | 959 | 10.92 | 13.86 | – | – | – |
| total | market | 479 | 10.54 | 13.25 | – | – | – |
| winner | baseline | 957 | – | – | 0.2355 | 0.6650 | 0.051 |
| winner | v1 | 957 | – | – | 0.2306 | 0.6533 | 0.028 |
| winner | market | 477 | – | – | 0.2112 | 0.6094 | 0.071 |

## holdout

| metric | model | n | MAE | RMSE | Brier | log loss | ECE |
|---|---|---|---|---|---|---|---|
| anytimeTD | baseline | 6964 | – | – | 0.1630 | 0.5014 | 0.073 |
| anytimeTD | v1 | 6964 | – | – | 0.1624 | 0.4997 | 0.066 |
| cover | v1 | 259 | – | – | 0.2573 | 0.7094 | 0.090 |
| cover | market | 259 | – | – | 0.2501 | 0.6934 | 0.033 |
| margin | baseline | 411 | 10.22 | 13.14 | – | – | – |
| margin | v1 | 411 | 9.98 | 12.77 | – | – | – |
| margin | market | 263 | 9.35 | 11.81 | – | – | – |
| over | v1 | 264 | – | – | 0.2838 | 0.7683 | 0.164 |
| over | market | 264 | – | – | 0.2498 | 0.6928 | 0.048 |
| passYds | baseline | 2067 | – | – | 0.2195 | 0.6322 | 0.041 |
| passYds | v1 | 2067 | – | – | 0.2318 | 0.6578 | 0.101 |
| passYds:value | baseline | 689 | 65.68 | 83.52 | – | – | – |
| rec | baseline | 14745 | – | – | 0.1361 | 0.4341 | 0.069 |
| rec | v1 | 14745 | – | – | 0.2033 | 0.5987 | 0.234 |
| rec:value | baseline | 4915 | 1.43 | 1.90 | – | – | – |
| recYds | baseline | 14745 | – | – | 0.1288 | 0.4169 | 0.079 |
| recYds | v1 | 14745 | – | – | 0.2042 | 0.6013 | 0.266 |
| recYds:value | baseline | 4915 | 20.17 | 27.66 | – | – | – |
| rushYds | baseline | 6804 | – | – | 0.1282 | 0.4144 | 0.064 |
| rushYds | v1 | 6804 | – | – | 0.2018 | 0.5956 | 0.247 |
| rushYds:value | baseline | 2268 | 19.47 | 28.14 | – | – | – |
| total | baseline | 411 | 11.08 | 13.85 | – | – | – |
| total | v1 | 411 | 11.10 | 13.81 | – | – | – |
| total | market | 264 | 10.41 | 13.23 | – | – | – |
| winner | baseline | 409 | – | – | 0.2266 | 0.6443 | 0.053 |
| winner | v1 | 409 | – | – | 0.2204 | 0.6283 | 0.038 |
| winner | market | 251 | – | – | 0.2123 | 0.6096 | 0.047 |
