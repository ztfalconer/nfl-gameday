"""Are out-of-line quotes real? Aggregates only. Usage: python quote_check.py <books.jsonl> <all.gz> <props.jsonl> <f.gz> <ledger dir> <games.csv>"""
import sys, io, contextlib, os, numpy as np, pandas as pd
H = os.path.dirname(os.path.abspath(__file__)); a = sys.argv[:]
def load(f, args):
    sys.argv = ['x'] + args
    with contextlib.redirect_stdout(io.StringIO()): ns = {}; exec(compile(open(f'{H}/{f}').read(), f, 'exec'), ns)
    return ns
B = load('books_test.py', a[1:3]); P = B['P']; REF = B['REF']; others = B['others']; E = B['E']; K3 = ['game', 'pl', 'st', 'snap', 'bk']
F = others(P, REF, 3).dropna(subset=['fair']); F['gap'] = (F.p - F.fair).abs(); F['bad'] = F.gap > .08; F['nl'] = F.merge(P.groupby(K3).size().rename('nl').reset_index(), on=K3, how='left').nl.values
print('share of quotes more than 8 points from the consensus'); print((100 * F.pivot_table(index='bk', columns='st', values='bad', aggfunc='mean')).round(1).to_string())
d = F[F.bk == 'draftkings']; print('DraftKings by week', (100 * d.groupby('week').bad.mean()).round(1).to_dict()); print('by full-game label', (100 * d.groupby('ot').bad.mean()).round(1).to_dict(), 'by number of lines', (100 * d.groupby(d.nl.clip(upper=6)).bad.mean()).round(1).to_dict())
x = d[d.bad]; print('bad DK quotes: over cheaper than consensus', round((x.p < x.fair).mean(), 2), 'games', x.game.nunique(), 'players', x.pl.nunique(), 'median p', round(x.p.median(), 2), 'median consensus', round(x.fair.median(), 2), 'result over', round(x.y.mean(), 2))
m = P[P.bk == 'draftkings'].sort_values(['game', 'pl', 'st', 'snap', 'line']); m['up'] = m.groupby(['game', 'pl', 'st', 'snap']).p.diff() > .02; print('DK ladders where a higher line is more likely (impossible)', round(100 * m.groupby(['game', 'pl', 'st', 'snap']).up.any().mean(), 1), '%')
cp = lambda z: z.assign(c=(z.p - .5).abs()).sort_values('c').drop_duplicates(['game', 'pl', 'st', 'bk'])
z = cp(P[P.snap == '20h']); w = z.pivot_table(index=['game', 'pl', 'st'], columns='bk', values='line'); o = w.drop(columns='draftkings').median(axis=1); g = (w.draftkings - o); s = g.index.get_level_values('st'); 
for st in ('rec_yds', 'rush_yds', 'rec', 'pass_yds'): q = g[s == st].dropna(); print(st, 'DK balanced line minus other books: median', q.median(), 'share off by >15%', round((q.abs() > .15 * o[q.index].clip(lower=5)).mean(), 3))
# app's own record
L = pd.read_json(f'{a[5]}/predictions-2026.jsonl', lines=True, dtype={'gid': str}); L = L[L.price.notna() & (L.market == 'PLY')].copy(); L['pl'] = L.player.map(B['nn']); L['st'] = L.stat.map({'rush.yds': 'rush_yds', 'rec.yds': 'rec_yds', 'rec.rec': 'rec', 'pass.yds': 'pass_yds'}); gm = pd.read_csv(a[6], low_memory=False); gm = gm[gm.espn.notna()]; L['game'] = L.gid.map(dict(zip(gm.espn.astype(int).astype(str), gm.game_id))); L = L.sort_values('ts').drop_duplicates(['game', 'pl', 'st'])
j = L.merge(F[(F.bk == 'draftkings') & (F.snap == '20h')], on=['game', 'pl', 'st'], suffixes=('_l', '')); j = j[j.line_l == j.line]; j['dec'] = np.where(j.price > 0, 1 + j.price / 100, 1 + 100 / j.price.abs()); j['ok'] = (j.dec - np.where(j.kind == 'over', j.o, j.u)).abs() < .05; print('app record agrees with DK history: normal quotes', round(j[~j.bad].ok.mean(), 2), len(j[~j.bad]), '| out-of-line quotes', round(j[j.bad].ok.mean(), 2) if j.bad.any() else None, int(j.bad.sum()))
# re-score with quotes that other books confirm (within 8 points, 2+ others at the same line)
C = others(P[P.bk.isin(['draftkings', 'fanduel'])], REF, 2).dropna(subset=['fair']); C['good'] = (C.p - C.fair).abs() <= .08; good = C[C.good].set_index(['game', 'pl', 'st', 'snap', 'bk', 'line']).index
T = load('props_test.py', a[3:5]); D = T['D'].copy(); D['snap'] = D.snap.map({'bet': '20h', 'close': 'close'}); ix = pd.MultiIndex.from_frame(D[['game', 'pl', 'st', 'snap', 'bk', 'line']]); D['good'] = ix.isin(good); D['known'] = ix.isin(C.set_index(['game', 'pl', 'st', 'snap', 'bk', 'line']).index); D['fair'] = C.drop_duplicates(['game', 'pl', 'st', 'snap', 'bk', 'line']).set_index(['game', 'pl', 'st', 'snap', 'bk', 'line']).fair.reindex(ix).values
b = D[D.snap == '20h']; print('earlier test quotes: checkable', round(b.known.mean(), 2), 'contradicted', round((b.known & ~b.good).mean(), 3))
def bets(d, c, w):
    p = w * d[c] + (1 - w) * d.mkt; eo, eu = p * d.o - 1, (1 - p) * d.u - 1; x = d.assign(ev=np.maximum(eo, eu), over=eo >= eu); x = x[x.ev > 0].sort_values('ev', ascending=False).drop_duplicates(['game', 'pl', 'st']); x['pnl'] = np.where(x.over, np.where(x.y == 1, x.o - 1, -1.), np.where(x.y == 0, x.u - 1, -1.)); return x
for n, c, w in (('V3 15%', 'v3', .15), ('V3 35%', 'v3', .35), ('current 35%', 'prod', .35)):
    for t, dd in (('all', b), ('confirmed only', b[b.good]), ('contradicted', b[b.known & ~b.good]), ('not checkable', b[~b.known])):
        x = bets(dd, c, w)
        if len(x) > 9: r = E.cboot(x.pnl.values, x.game.values); print(f'{n:12s} {t:15s} bets {len(x):5d} ROI {100*r[0]:+.1f}% [{100*r[1]:+.1f}, {100*r[2]:+.1f}]')
        else: print(n, t, 'bets', len(x))
q = b[b.good].sort_values('bk').drop_duplicates(['game', 'pl', 'st'])
for n, c in (('current', 'prod'), ('V3', 'v3')): r = E.cboot(((q[c] - q.y) ** 2 - (q.mkt - q.y) ** 2).values, q.game.values); print('confirmed lines', len(q), n, 'Brier minus market', [round(float(v), 4) for v in r[:3]], 'weight', round(T['wt'](q, c), 2))
for th in (.0, .02): x = B['bets'](F[F.bk.isin(['draftkings', 'fanduel']) & (F.snap == '20h') & ~F.bad & F.fair.between(.1, .9)], th); B['show'](f'rule 1 without out-of-line quotes, >{th}', x)
