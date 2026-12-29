"""Scores PLAN_books.md. Prints aggregates only. Usage: python books_test.py <books.jsonl> <all_2026.json.gz>"""
import sys, gzip, json, re, unicodedata, collections, numpy as np, pandas as pd, evaluate as E
from dist import GRID
from sklearn.linear_model import LogisticRegression
def nn(s): s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower(); s = re.sub(r"[.'’]", '', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s); return re.sub('[^a-z]', '', s)
def flip(s): a = s.split(','); return nn(a[1] + ' ' + a[0]) if len(a) == 2 else nn(s)
names = {k: flip(v) for k, v in json.load(open(sys.argv[1] + '.names')).items()}; A = {(g, nn(p), s): v for g, p, s, v in json.load(gzip.open(sys.argv[2], 'rt'))}
r = []; tot = 0
for g in map(json.loads, open(sys.argv[1])):
    for bk, sn, pid, st, line, ot, o, u in g['odds']:
        tot += 1; a = A.get((g['game_id'], names.get(pid), st))
        if a is None or line % 1 == 0 or not ot: continue   # see quote_check.py
        if u is not None and not .97 <= 1 / o + 1 / u <= 1.25: continue
        f = lambda t: np.nan if t not in a else (1 - np.exp(-a[t])) if st == 'td' else float(np.interp(line + .5, GRID[st], a[t]))
        r.append((g['game_id'], a['week'], names[pid], a['pos'], st, sn, bk, line, ot, o, u or np.nan, int(a['y'] > line), f('v3'), f('v3s')))
Q = pd.DataFrame(r, columns='game week pl pos st snap bk line ot o u y v3 v3s'.split()).sort_values('ot', ascending=False).drop_duplicates(['game', 'pl', 'st', 'snap', 'bk', 'line'])
Q['p'] = (1 / Q.o) / (1 / Q.o + 1 / Q.u); Q['vig'] = 1 / Q.o + 1 / Q.u - 1; US = ['draftkings', 'fanduel']; K = ['game', 'pl', 'st', 'snap', 'line']; lo = lambda p: np.log(np.clip(p, .02, .98) / (1 - np.clip(p, .02, .98)))
print(f'{tot} quotes, {len(Q)} usable, {Q.game.nunique()} games, weeks {Q.week.min()}-{Q.week.max()}'); t = Q[(Q.st != 'td') & Q.p.between(.35, .65)]; print(t[t.snap == '20h'].groupby('bk').agg(games=('game', 'nunique'), lines=('p', 'size'), margin=('vig', lambda v: round(100 * v.median(), 1))).to_string())
P = Q[Q.p.notna() & (Q.st != 'td')].copy(); REF = P[P.vig <= .15]
def others(d, ref, kmin):   # median fair probability at the other books, same line and moment
    m = d.reset_index().merge(ref[K + ['bk', 'p']].rename(columns={'bk': 'b2', 'p': 'p2'}), on=K); m = m[m.b2 != m.bk]; g = m.groupby('index').p2.agg(['median', 'size']); g = g[g['size'] >= kmin]; return d.assign(fair=g['median'], nb=g['size'])
D = others(P[P.bk.isin(US)], REF, 3); CL = REF[REF.snap == 'close'].groupby(['game', 'pl', 'st', 'line']).p.agg(['median', 'size']); CL = CL[CL['size'] >= 3]['median'].rename('cl')
bs = lambda v, g: '%+.4f [%+.4f, %+.4f]' % E.cboot(np.asarray(v, float), np.asarray(g))[:3]
print('\n== A. whose probability is most accurate? same lines, 20 hours out, 25-75% chance')
for bk in sorted(P.bk.unique()):
    d = others(P[(P.bk == bk) & (P.snap == '20h') & P.p.between(.25, .75)], REF, 3).dropna(subset=['fair']); d = d.sort_values('p', key=lambda s: abs(s - .5)).drop_duplicates(['game', 'pl', 'st'])
    if len(d) > 200: print(f'{bk:12s} n {len(d):5d} Brier {((d.p - d.y) ** 2).mean():.4f} | consensus of others minus this book {bs((d.fair - d.y) ** 2 - (d.p - d.y) ** 2, d.game)}')
def bets(d, th, pc='fair'):
    d = d.dropna(subset=[pc]); eo, eu = d[pc] * d.o - 1, (1 - d[pc]) * d.u - 1; x = d.assign(ev=np.maximum(eo, eu), over=eo >= eu); x = x[x.ev > th].sort_values('ev', ascending=False).drop_duplicates(['game', 'pl', 'st']); x['odds'] = np.where(x.over, x.o, x.u); x['pnl'] = np.where(np.where(x.over, x.y, 1 - x.y) == 1, x.odds - 1, -1.); x = x.merge(CL, left_on=['game', 'pl', 'st', 'line'], right_index=True, how='left'); x['clv'] = np.where(x.over, x.cl, 1 - x.cl) * x.odds - 1; return x
def show(n, x):
    if len(x) < 15: return print(f'{n:52s} bets {len(x)}')
    m, l, h, k = E.cboot(x.pnl.values, x.game.values); c = x.dropna(subset=['clv']); s = ''
    if len(c) > 15: a = E.cboot(c.clv.values, c.game.values); s = f'| value at close {100*a[0]:+.1f}% [{100*a[1]:+.1f}, {100*a[2]:+.1f}] on {len(c)}'
    print(f'{n:52s} bets {len(x):5d} games {k:3d} odds {x.odds.mean():.2f} expected {100*x.ev.mean():+.1f}% ROI {100*m:+6.1f}% [{100*l:+.1f}, {100*h:+.1f}] {s}')
print('\n== B. rule 1: DraftKings/FanDuel out of line with at least 3 other books, same line'); B1 = {}
for sn in ('20h', '3h', 'close'):
    for th in (0, .02, .04): B1[sn, th] = x = bets(D[(D.snap == sn) & D.fair.between(.1, .9)], th); show(f'{sn}, expected value > {100*th:.0f}%' + (' <-- main rule' if (sn, th) == ('20h', .02) else ''), x)
x = B1['20h', .02]
for n, m in [('weeks 3-9', x.week <= 9), ('weeks 10-16', x.week >= 10), ('DraftKings', x.bk == 'draftkings'), ('FanDuel', x.bk == 'fanduel'), ('overs', x.over), ('unders', ~x.over), ('odds below +150', x.odds < 2.5)] + [(s, x.st == s) for s in ('rush_yds', 'rec_yds', 'rec', 'pass_yds')]: show('  main rule, ' + n, x[m])
for b in ('pinnacle', 'novig.us', 'kalshi'):
    d = others(P[P.bk.isin(US) & (P.snap == '20h')], REF[REF.bk == b], 1); show(f'  fair price from {b} alone, > 2%', bets(d[d.fair.between(.1, .9)], .02))
print('\n== C. rule 2: does V3 add to the consensus? one line per player, 20 hours out')
W = REF[REF.snap == '20h'].groupby(['game', 'week', 'pl', 'pos', 'st', 'line']).agg(fair=('p', 'median'), nb=('p', 'size'), y=('y', 'first'), v3=('v3', 'first'), v3s=('v3s', 'first')).reset_index(); W = W[(W.nb >= 3) & W.fair.between(.25, .75)].dropna(subset=['v3s', 'v3']); W['c'] = abs(W.fair - .5); W = W.sort_values(['nb', 'c'], ascending=[False, True]).drop_duplicates(['game', 'pl', 'st'])
print(f'{len(W)} player lines, Brier: consensus {((W.fair - W.y) ** 2).mean():.4f} V3 {((W.v3 - W.y) ** 2).mean():.4f} V3 without late info {((W.v3s - W.y) ** 2).mean():.4f}')
S = ['rec', 'rec_yds', 'rush_yds', 'pass_yds']; Z = {}
def fit(tr, te, c):   # result ~ consensus (fixed at 1) + shrunk weight per statistic on the disagreement, by Newton steps
    X = lambda d: np.c_[[((d.st == s) * (lo(d[c]) - lo(d.fair))).values for s in S]].T; a, b, w = X(tr), lo(tr.fair).values, np.zeros(4)
    for _ in range(25): p = 1 / (1 + np.exp(-(b + a @ w))); w = w - np.linalg.solve((a * (p * (1 - p))[:, None]).T @ a + 5 * np.eye(4), a.T @ (p - tr.y.values) + 5 * w)
    return 1 / (1 + np.exp(-(lo(te.fair).values + X(te) @ w))), w
for c in ('v3', 'v3s'):
    W['m_' + c] = np.nan
    for wk in range(8, W.week.max() + 1):
        te = W.week == wk
        if te.any(): W.loc[te, 'm_' + c], w = fit(W[W.week < wk], W[te], c)
    d = W.dropna(subset=['m_' + c]); _, w = fit(W, W, c); Z[c] = w; print(f'{c:4s} weights on all weeks', dict(zip(S, w.round(2))), f'| weeks 8+ n {len(d)}: log loss change vs consensus', bs(E.ll(d['m_' + c].values, d.y.values) - E.ll(d.fair.values, d.y.values), d.game))
print('\n== D. bets from the combined probability, weeks 8+ (weights from earlier weeks only)')
for c in ('v3', 'v3s'):
    d = D[(D.snap == '20h') & (D.week >= 8) & D[c].notna()].copy(); d['cp'] = np.nan
    for wk in range(8, D.week.max() + 1):
        te = d.week == wk
        if te.any(): d.loc[te & d.fair.notna(), 'cp'], _ = fit(W[W.week < wk], d[te & d.fair.notna()], c)
    for th in (0, .02, .04): show(f'consensus + {c}, > {100*th:.0f}%', bets(d[d.fair.between(.1, .9)], th, 'cp'))
x = B1['20h', .02].dropna(subset=['v3s']); ag = np.where(x.over, x.v3s > x.fair, x.v3s < x.fair); show('rule 1 where V3 (no late info) agrees', x[ag]); show('rule 1 where V3 disagrees', x[~ag])
print('\n== E. price shopping: expected return of a blind bet against the consensus, 20 hours out')
MI = ['draftkings', 'fanduel', 'betmgm', 'caesars', 'fanatics', 'betrivers', 'espnbet', 'bet365-nj']; d = others(P[(P.snap == '20h') & P.bk.isin(MI)], REF, 3).dropna(subset=['fair']); d = d[d.fair.between(.3, .7)]; d['eo'] = d.fair * d.o - 1; d['eu'] = (1 - d.fair) * d.u - 1
print('one book', {b: f'{50*(z.eo.mean() + z.eu.mean()):+.1f}%' for b, z in d.groupby('bk')}); z = d[d.bk.isin(US)].groupby(['game', 'pl', 'st'])[['eo', 'eu']].max(); print(f'best of DraftKings and FanDuel {50*(z.eo.mean() + z.eu.mean()):+.1f}%'); z = d.groupby(['game', 'pl', 'st'])[['eo', 'eu']].max(); print(f'best of all {len(MI)} {50*(z.eo.mean() + z.eu.mean()):+.1f}%, share of sides at or above fair {50*((z.eo >= 0).mean() + (z.eu >= 0).mean()):.0f}%')
print('\n== F. touchdowns'); T = Q[(Q.st == 'td')]; two = T[T.p.notna() & (T.vig <= .15)]; print('two-sided books', two[two.snap == '20h'].bk.value_counts().to_dict())
if len(two):
    c = two.groupby(['game', 'pl', 'snap']).p.agg(['median', 'size']).reset_index(); u = T[T.bk.isin(US)].merge(c, on=['game', 'pl', 'snap'], how='left').rename(columns={'median': 'fair'}); z = u[u.snap == '20h'].dropna(subset=['fair'])
    q = z.drop_duplicates(['game', 'pl']); print(f'fair price from two-sided books: n {len(q)} mean {q.fair.mean():.3f} scored {q.y.mean():.3f}'); 
    if 'v3' in q: q = q.dropna(subset=['v3']); print(f'Brier two-sided {((q.fair - q.y) ** 2).mean():.4f} V3 {((q.v3 - q.y) ** 2).mean():.4f} difference {bs((q.v3 - q.y) ** 2 - (q.fair - q.y) ** 2, q.game)}')
    for sn in ('20h', 'close'):
        for th in (0, .02, .04, .1):
            x = u[(u.snap == sn)].dropna(subset=['fair']); x['ev'] = x.fair * x.o - 1; x = x[x.ev > th].sort_values('ev', ascending=False).drop_duplicates(['game', 'pl']); x['odds'] = x.o; x['pnl'] = np.where(x.y == 1, x.o - 1, -1.); cl = c[c.snap == 'close'][['game', 'pl', 'median']]; x = x.merge(cl, on=['game', 'pl'], how='left'); x['clv'] = x['median'] * x.o - 1; show(f'TD yes, {sn}, > {100*th:.0f}%', x)
y = T[(T.snap == '20h') & T.bk.isin(US)].sort_values('o', ascending=False).drop_duplicates(['game', 'pl'])
for a, b in ((1, 2), (2, 3), (3, 6), (6, 200)): z = y[(y.o > a) & (y.o <= b)]; show(f'every TD yes, decimal odds {a}-{b}, best of two', z.assign(odds=z.o, ev=0, clv=np.nan, pnl=np.where(z.y == 1, z.o - 1, -1.)))
