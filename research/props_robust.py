"""Stress tests of the season market test. Prints aggregates only. Usage: python props_robust.py <props.jsonl> <forecasts> <strict forecasts> <ledger dir> <games.csv>"""
import sys, io, contextlib, json, numpy as np, pandas as pd, evaluate as E
def load(fc):
    sys.argv = ['x', P, fc]
    with contextlib.redirect_stdout(io.StringIO()): ns = {}; exec(compile(open(__file__.replace('props_robust', 'props_test')).read(), 'props_test', 'exec'), ns)
    return ns
P, F1, F2, LD, GAMES = sys.argv[1:6]; N = load(F1); S = load(F2); D = N['D']; key = ['game', 'pl', 'st', 'bk', 'snap']; D = D.merge(S['D'][key + ['v3']].rename(columns={'v3': 'v3s'}), on=key); lo = N['lo']
print('unmatched player-games', len(N['un']), 'of', len({k for k, s in N['q']}), '| by week 3:', sum('_03_' in k[0] for k in N['un'])); D['ho'] = D.season * 100 + D.week
cons = D.groupby(['game', 'pl', 'st', 'snap', 'line']).mkt.transform('mean'); D['mc'] = cons
def bets(d, c, w, th=0, m='mkt'):
    p = w * d[c] + (1 - w) * d[m]; eo, eu = p * d.o - 1, (1 - p) * d.u - 1; x = d.assign(ev=np.maximum(eo, eu), over=eo >= eu); x = x[x.ev > th].sort_values('ev', ascending=False).drop_duplicates(['game', 'pl', 'st'])
    x['pnl'] = np.where(x.over, np.where(x.y == 1, x.o - 1, -1.), np.where(x.y == 0, x.u - 1, -1.)); return x
def show(n, x):
    if len(x) < 20: return print(f'{n:58s} bets {len(x)}')
    m, l, h, k = E.cboot(x.pnl.values, x.game.values); print(f'{n:58s} bets {len(x):5d} games {k:3d} ROI {100*m:+6.1f}% [{100*l:+.1f}, {100*h:+.1f}]')
B, C = D[D.snap == 'bet'], D[D.snap == 'close']
for c, t in (('v3', 'V3 as built'), ('v3s', 'V3 without late information'), ('prod', 'production')):
    for w in (.10, .15, .20, .25, .35, .5, 1.): show(f'{t}, weight {w:.2f}, any +EV', bets(B, c, w))
    for w in (.15, .35): show(f'{t}, weight {w:.2f}, CLOSING price', bets(C, c, w))
    for w in (.15, .35):
        for n, z in (('weeks 4-9', B[B.ho <= 202609]), ('weeks 10-16', B[B.ho > 202609]), ('DraftKings only', B[B.bk == 'draftkings']), ('FanDuel only', B[B.bk == 'fanduel'])): show(f'{t}, weight {w:.2f}, {n}', bets(z, c, w))
        show(f'{t}, weight {w:.2f}, both-book average as market', bets(B, c, w, m='mc'))
    x = B.sort_values('bk').drop_duplicates(['game', 'pl', 'st']); br = (x[c] - x.y) ** 2 - (x.mkt - x.y) ** 2; print(f'   Brier minus market', [round(float(v), 4) for v in E.cboot(br.values, x.game.values)[:3]])
    for n, z in (('weeks 4-9', x[x.ho <= 202609]), ('weeks 10-16', x[x.ho > 202609])): print(f'   weight on disagreement {n}: {N["wt"](z, c):+.2f}')
x = bets(B, 'v3', .15); print('\nthe 15%% V3 bets: mean model prob on side %.2f, market %.2f, margin %.1f%%, mean odds %.2f, share over %.2f, by stat %s, by pos %s, median games this season %.0f' % (np.where(x.over, x.v3, 1 - x.v3).mean(), np.where(x.over, x.mkt, 1 - x.mkt).mean(), 100 * x.vig.mean(), np.where(x.over, x.o, x.u).mean(), x.over.mean(), x.st.value_counts().to_dict(), x.pos.value_counts().to_dict(), x.gps.median()))
top = x.groupby('pl').pnl.agg(['size', 'sum']).sort_values('sum'); print('distinct players', len(top), '| units: total %.1f, top 5 players %.1f' % (x.pnl.sum(), top['sum'].tail(5).sum()))
# permutation: shuffle V3's edge among lines within a statistic, keeping prices and results
rng = np.random.default_rng(5); r = []
for _ in range(300):
    z = B.copy(); z['g'] = z.v3 - z.mkt; k = z[['game', 'pl', 'st']].drop_duplicates(); k['j'] = k.groupby('st').pl.transform(lambda s: rng.permutation(len(s))); k0 = k.sort_values(['st', 'j']); g = z.groupby(['game', 'pl', 'st']).g.mean().reset_index(); k0 = k0.merge(g, on=['game', 'pl', 'st']); k2 = k.sort_values(['st', 'game', 'pl']).reset_index(drop=True); k2['gs'] = k0.sort_values(['st', 'j']).g.values; z = z.merge(k2[['game', 'pl', 'st', 'gs']], on=['game', 'pl', 'st']); z['v3'] = (z.mkt + z.gs).clip(.01, .99); r.append([bets(z, 'v3', w).pnl.mean() for w in (.15, .35)])
r = np.array(r); print('shuffled-edge ROI, 95%% range: weight .15 [%.1f, %.1f], .35 [%.1f, %.1f]' % tuple(100 * v for j in (0, 1) for v in np.quantile(r[:, j], [.025, .975])))
# cross-check with prices the app itself recorded
try:
    L = pd.read_json(f'{LD}/predictions-2026.jsonl', lines=True, dtype={'gid': str, 'pid': str}); L = L[L.price.notna() & (L.market == 'PLY')].copy()
    L['pl'] = L.player.map(N['nn']); L['st'] = L.stat.map({'rush.yds': 'rush_yds', 'rec.yds': 'rec_yds', 'rec.rec': 'rec', 'pass.yds': 'pass_yds'})
    gm = pd.read_csv(GAMES, low_memory=False); gm = gm[gm.espn.notna()]; L['game'] = L.gid.map(dict(zip(gm.espn.astype(int).astype(str), gm.game_id)))
    j = L.sort_values('ts').drop_duplicates(['game', 'pl', 'st']).merge(D[(D.bk == 'draftkings')], on=['game', 'pl', 'st'], suffixes=('_l', '')); d = np.where(j.price > 0, 1 + j.price / 100, 1 + 100 / j.price.abs()); q = np.where(j.kind == 'over', j.o, j.u)
    for s in ('bet', 'close'): m = (j.snap == s); e = m & (j.line_l == j.line); print(f'app record vs history, {s}: {m.sum()} shared, same line {100*(e.sum()/max(1, m.sum())):.0f}%, median price gap on same line {np.median(np.abs(d - q)[e]):.3f}, within .05: {100*np.mean(np.abs(d - q)[e] < .05):.0f}%')
except Exception as e: print('ledger check failed', type(e).__name__, e)
