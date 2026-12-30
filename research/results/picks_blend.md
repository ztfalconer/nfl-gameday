# How the bet pages turn the model's numbers into chances (2026-12-30)

The frozen model is unchanged. `picks-core.js` uses this for choosing bets and parlays only.

**Trust in the model** (weight on its disagreement with the DraftKings/FanDuel price, `season_test.txt`): catches 0.15, receiving yards 0.20 (0.19 measured), rushing yards 0 (-0.16), passing yards 0 (-0.42), touchdowns 0.10 (not measured, set low).

**Season hit rate** (2026 weeks 3-16, 208 games, 17,995 lines at 20 hours, games-clustered 95% intervals): weight +0.21 [+0.03, +0.42] for receiving yards; catches +0.06, rushing -0.01, passing -0.54, touchdowns -0.08. Last five games add nothing. Bets that had hit in 85%+ of 8+ games at decimal 1.4 or more: 118 bets, past rate 90%, price implied 58%, hit 49%, ROI -15.5% [-31.7, +1.0].

**Weather** (2021-2026, each player against his own average in other games that season, compared with calm dry days):
passing yards wind 10-15 mph -7.4%, rain .1-.25in -6.0%, rain .25in+ -19.4%, snow -11.5%, below 20F -13.8%; receiving yards -9.3%, -10.1%, -21.8%, -10.7%, -12.9%, wind 20+ -27.4% (10 games); catches -6.3%, -5.4%, -18.3%, -11.3%, -6.5%, -20.4%; rushing yards snow +30.5%, otherwise near zero. Domes match calm days. A player's own bad-weather record does not repeat (correlation 0.25 to -0.34 on small groups), so only league-wide effects are used, trimmed toward zero.
Against prices the weather effect left over was small and uncertain (rain on catches and receiving yards -0.07 [-0.33, +0.16] log-odds): the books mostly price it in.

**Teammates out** (2021-2026, against each player's last 8 games): top receiver (6+ targets) out: #2 targets +12.2% [+4, +21], #3 +15.0% [+6, +25]; lead back (9+ carries) out: #2 back carries +74.5% [+59, +90]. Against prices (2026 weeks 3-16): receiving overs on teammates of a missing top receiver, price 50%, hit 39%, 269 bets in 35 games, -0.41 [-0.71, -0.12] log-odds; touchdowns -0.49 [-0.81, -0.19]; lead back out, rushing overs -0.22 [-0.64, +0.16]. About ten cuts were looked at, so the pages use half (0.20) and only for receivers.

**College football, 2026** (672 games from Sept 8, about 154,000 FanDuel and 86,000 DraftKings prices, 5 hours and 24 minutes before kickoff). DraftKings passing and rushing yards, and about 38% of its receiving yards, were half-game numbers filed as full-game (full-game results beat those prices by 36 to 49 points), so DraftKings counts only for catches and touchdowns here. The first run, before that was found, showed +50% to +100% and was thrown out.
- Season hit rate adds to the price: +0.22 [+0.13, +0.31] of the way (FanDuel alone); first half +0.20, second half +0.18, playoff teams +0.21 [+0.06, +0.37]. By stat (first / second half): TD .43 / .30, catches .18 / .33, receiving yards .04 / .20, rushing .10 / .12 (not sure), passing .62 / -.24 (not reliable). Used: TD .30, catches .20, receiving yards .12, rushing and passing .05.
- Rushing overs: fair price 50%, hit 44%, [-8.6, -2.7] points. 2.5 points come off.
- Best bets under these settings before the rushing change: 516 bets, +5% [-5, +15]; with it 624 bets, +3% [-6, +12]; the last 24 minutes +1% to +3%. Players on playoff teams 97 bets, +16% [-7, +40]. No setting is clearly above zero, and the pulls were chosen on the same games.
- When the two books disagree a lot (12+ points), the better price won nothing extra: 159 bets, -4% [-24, +16].
- 85%+ record at -250 or better: 531 bets, price 60%, hit 60%, +4% [-6, +12].
