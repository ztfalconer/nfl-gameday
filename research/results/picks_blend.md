# How the bet pages turn the model's numbers into chances (2026-12-30)

The frozen model is unchanged. `picks-core.js` uses this for choosing bets and parlays only.

**Trust in the model** (weight on its disagreement with the DraftKings/FanDuel price, `season_test.txt`): catches 0.15, receiving yards 0.20 (0.19 measured), rushing yards 0 (-0.16), passing yards 0 (-0.42), touchdowns 0.10 (not measured, set low).

**Season hit rate** (2026 weeks 3-16, 208 games, 17,995 lines at 20 hours, games-clustered 95% intervals): weight +0.21 [+0.03, +0.42] for receiving yards; catches +0.06, rushing -0.01, passing -0.54, touchdowns -0.08. Last five games add nothing. Bets that had hit in 85%+ of 8+ games at decimal 1.4 or more: 118 bets, past rate 90%, price implied 58%, hit 49%, ROI -15.5% [-31.7, +1.0].

**Weather** (2021-2026, each player against his own average in other games that season, compared with calm dry days):
passing yards wind 10-15 mph -7.4%, rain .1-.25in -6.0%, rain .25in+ -19.4%, snow -11.5%, below 20F -13.8%; receiving yards -9.3%, -10.1%, -21.8%, -10.7%, -12.9%, wind 20+ -27.4% (10 games); catches -6.3%, -5.4%, -18.3%, -11.3%, -6.5%, -20.4%; rushing yards snow +30.5%, otherwise near zero. Domes match calm days. A player's own bad-weather record does not repeat (correlation 0.25 to -0.34 on small groups), so only league-wide effects are used, trimmed toward zero.
Against prices the weather effect left over was small and uncertain (rain on catches and receiving yards -0.07 [-0.33, +0.16] log-odds): the books mostly price it in.

**Teammates out** (2021-2026, against each player's last 8 games): top receiver (6+ targets) out: #2 targets +12.2% [+4, +21], #3 +15.0% [+6, +25]; lead back (9+ carries) out: #2 back carries +74.5% [+59, +90]. Against prices (2026 weeks 3-16): receiving overs on teammates of a missing top receiver, price 50%, hit 39%, 269 bets in 35 games, -0.41 [-0.71, -0.12] log-odds; touchdowns -0.49 [-0.81, -0.19]; lead back out, rushing overs -0.22 [-0.64, +0.16]. About ten cuts were looked at, so the pages use half (0.20) and only for receivers.
