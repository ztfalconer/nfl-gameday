# Multi-book tests (written 2026-12-29, before any multi-book price was scored)
Data: 2026 weeks 3-16, 11 books, prices at 20 hours, 3 hours and 15 minutes before kickoff. Bets only at DraftKings and FanDuel. Weeks 3-9 are for choosing, weeks 10-16 for checking.
1. **Out-of-line price.** Fair probability = median of the margin-free probability at every *other* book quoting the exact same line at the same moment (at least 3 books). Bet when expected value is above 0%, 2% and 4%. Main rule: 2% at 20 hours. Also with Pinnacle alone.
2. **Market-aware V3.** Result ~ fair probability + V3's disagreement, one weight per statistic, refit weekly on earlier weeks only. Does it beat the fair price alone?
3. **Combined.** Rule 1 bets split by whether V3 agrees.
4. **Touchdowns.** Fair probability from books with both yes and no prices; bet DraftKings/FanDuel "yes" above fair by the same thresholds.
Success = better accuracy than the DraftKings/FanDuel price, a positive move by the close, and the same sign in both halves. ROI alone does not count. Everything else is exploratory.
