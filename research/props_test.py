"""Market test on real prices: market vs production vs V3 for every balanced player line, same players, lines and timestamps.
Prints aggregates only. Usage: python props_test.py <props.jsonl> <forecasts.json.gz>"""
import sys, re, gzip, json, unicodedata, numpy as np, pandas as pd, evaluate as E
from dist import GRID
from sklearn.linear_model import LogisticRegression
from scipy.stats import norm
def nn(s): s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower(); s = re.sub(r"[.'’]", '', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s); return re.sub('[^a-z]', '', s)
def flip(s): a = s.split(','); return nn(a[1] + ' ' + a[0]) if len(a) == 2 else nn(s)
names = {k: flip(v) for k, v in json.load(open(sys.argv[1] + '.names')).items()}; F = {}
for r in json.load(gzip.open(sys.argv[2], 'rt')): F[(r[0], nn(r[3]), r[5])] = r
q = {}; lines = 0; un = set()
for g in map(json.loads, open(sys.argv[1])):
    for bk, snap, pid, st, ot, line, o, u, ts in g['odds']:
        if pid not in names or not ot: continue   # markets without the overtime label are mostly a different bet (see quote_check.py)
        k = (g['game_id'], names[pid], st); lines += 1; z = q.setdefault((k, snap), {}); 
        if bk not in z or ot > z[bk][0]: z[bk] = (ot, line, o, u, ts)
rows = []
for (k, snap), z in q.items():
    f = F.get(k)
    if f is None: un.add(k); continue
    g = GRID[k[2]]
    for bk, (ot, line, o, u, ts) in z.items():
        if line % 1 == 0: continue
        a, b = 1 / o, 1 / u; t = np.floor(line) + 1; at = lambda s: float(np.interp(t, g, s)) if t <= g[-1] else np.nan
        rows.append(dict(game=k[0], season=f[1], week=f[2], pl=k[1], st=k[2], pos=f[4], bk=bk, snap=snap, line=line, o=o, u=u, vig=a + b - 1, mkt=a / (a + b), prod=at(f[9]), v3=at(f[10]), y=int(f[6] > line), act=f[6], mp=f[7], mv=f[8], gps=f[11], sd=f[12], tot=f[13]))
D = pd.DataFrame(rows).dropna(subset=['prod', 'v3']); B = D[D.snap == 'bet']; C = D[D.snap == 'close']; print(f'{lines} balanced quotes; matched to a forecast: {len(D)}; games {D.game.nunique()} (weeks {dict(D[D.season==2026].groupby("week").game.nunique())}); median book margin {100*D.vig.median():.1f}%')
one = lambda d: d.sort_values('bk').drop_duplicates(['game', 'pl', 'st'])   # DraftKings when both books quote
def table(d, title):
    print(f'\n== {title}'); br = lambda c, x: ((x[c] - x.y) ** 2)
    for n, x in [('ALL', d)] + list(d.groupby('st')):
        s = f'{n:9s} n {len(x):5d} games {x.game.nunique():3d} over {x.y.mean():.3f} | Brier market {br("mkt", x).mean():.4f} prod {br("prod", x).mean():.4f} v3 {br("v3", x).mean():.4f}'
        for a, b in (('prod', 'mkt'), ('v3', 'mkt'), ('v3', 'prod')): m, l, h, _ = E.cboot((br(a, x) - br(b, x)).values, x.game.values); s += f' | {a}-{b} {m:+.4f} [{l:+.4f},{h:+.4f}]'
        print(s, f'| miss line {abs(x.line - x.act).mean():.2f} prod {abs(x.mp - x.act).mean():.2f} v3 {abs(x.mv - x.act).mean():.2f}')
b1, c1 = one(B), one(C); table(b1, 'price 20 hours before kickoff'); table(c1, 'closing price')
print('\n== does the model add anything to the market? (logistic: result ~ market + weight x model disagreement; 0 = nothing, 1 = model fully right)')
lo = lambda p: np.log(np.clip(p, .02, .98) / (1 - np.clip(p, .02, .98)))
def wt(x, c):
    X = np.c_[lo(x.mkt), lo(x[c]) - lo(x.mkt)]; return LogisticRegression(C=1e6).fit(X, x.y).coef_[0][1]
rng = np.random.default_rng(2)
for n, x in [('ALL', b1)] + list(b1.groupby('st')):
    gs = x.game.unique(); idx = {g: v.index.values for g, v in x.groupby('game')}
    for c in ('prod', 'v3'): bs = [wt(x.loc[np.concatenate([idx[g] for g in rng.choice(gs, len(gs))])], c) for _ in range(300)]; print(f'{n:9s} {c:5s} weight {wt(x, c):+.2f} [{np.quantile(bs, .025):+.2f}, {np.quantile(bs, .975):+.2f}]')
G = np.arange(0, 1.01, .05); wk = b1.season * 100 + b1.week; first, last = b1[wk <= 202609], b1[wk > 202609]; ll = lambda w, c, x: E.ll((w * x[c] + (1 - w) * x.mkt).values, x.y.values).mean()
for c in ('prod', 'v3'): w = G[np.argmin([ll(g, c, first) for g in G])]; print(f'{c}: blend chosen on weeks to 9 = {w:.2f}; weeks 10-16 log loss: market {ll(0, c, last):.4f}, chosen {ll(w, c, last):.4f}, 15% {ll(.15, c, last):.4f}, 35% {ll(.35, c, last):.4f}, model alone {ll(1, c, last):.4f}')
print('\n== betting at the recorded price 20 hours out, flat stakes, best of the two books')
def bets(p_of, th=0):
    r = []
    for _, x in B.groupby(['game', 'pl', 'st']):
        best = None
        for t in x.itertuples():
            p = p_of(t)
            for side, pr, dc in (('over', p, t.o), ('under', 1 - p, t.u)):
                ev = pr * dc - 1
                if ev > th and (best is None or ev > best[0]): best = (ev, side, dc, t)
        if best: ev, side, dc, t = best; w = t.y if side == 'over' else 1 - t.y; r.append((t.game, t.st, side, ev, (dc - 1) if w else -1., (t.mkt if side == 'over' else 1 - t.mkt) * dc - 1, t.pl, t.line, t.bk, t.mkt))
    return pd.DataFrame(r, columns='game st side ev pnl fair pl line bk mkt'.split())
def dd(x): c = x.pnl.cumsum(); return (c.cummax() - c).max()
W = {}
for n, f, th in (('production, 35% blend, any +EV', lambda t: .35 * t.prod + .65 * t.mkt, 0), ('production alone, EV>5%', lambda t: t.prod, .05), ('V3, 15% blend, any +EV', lambda t: .15 * t.v3 + .85 * t.mkt, 0), ('V3, 35% blend, any +EV', lambda t: .35 * t.v3 + .65 * t.mkt, 0), ('V3 alone, EV>5%', lambda t: t.v3, .05), ('V3 alone, EV>15%', lambda t: t.v3, .15)):
    r = W[n] = bets(f, th)
    if len(r) < 5: print(f'{n:32s} {len(r)} bets'); continue
    m, l, h, k = E.cboot(r.pnl.values, r.game.values); print(f'{n:32s} bets {len(r):5d} games {k:3d} win {100*(r.pnl>0).mean():.1f}% ROI {100*m:+.1f}% [{100*l:+.1f}, {100*h:+.1f}] | expected if market right {100*r.fair.mean():+.1f}% | max drawdown {dd(r):.0f} units')
print('blind: every over', *[f'{100*v:+.1f}%' for v in E.cboot(np.where(b1.y == 1, b1.o - 1, -1.), b1.game.values)[:3]], '| every under', *[f'{100*v:+.1f}%' for v in E.cboot(np.where(b1.y == 0, b1.u - 1, -1.), b1.game.values)[:3]])
print('\n== by category and cut (exploratory; q = corrected for all rows shown)'); rr = []
for n in ('production, 35% blend, any +EV', 'V3, 35% blend, any +EV'):
    r = W[n].merge(b1[['game', 'pl', 'st', 'pos', 'gps', 'sd', 'tot']], on=['game', 'pl', 'st']); cuts = {'category': r.st, 'side': r.side, 'position': r.pos, 'category+side': r.st + ' ' + r.side, 'games played': pd.cut(r.gps, [-1, 5, 10, 20]).astype(str), 'game total': pd.cut(r.tot, [0, 42, 47, 70]).astype(str), 'model EV': pd.cut(r.ev, [0, .02, .05, .1, 9]).astype(str)}
    for c, v in cuts.items():
        for g, x in r.groupby(v):
            if len(x) < 60: continue
            z = x.groupby('game').pnl.agg(['sum', 'size']); m = x.pnl.mean(); se = np.sqrt(((z['sum'] - m * z['size']) ** 2).sum()) / len(x); rr.append((n[:10], c, g, len(x), len(z), 100 * m, 100 * x.fair.mean(), 2 * norm.sf(abs((m - x.fair.mean()) / se))))
t = pd.DataFrame(rr, columns='model cut group bets games ROI% if_market_right% p'.split()).sort_values('p'); k = len(t); t['q'] = (t.p * k / np.arange(1, k + 1))[::-1].cummin()[::-1].clip(upper=1); print(t.round(3).to_string(index=False))
print('\n== price movement, same book and line, 20h to close'); m = B.merge(C, on=['game', 'pl', 'st', 'bk'], suffixes=('', '_c')); same = m[m.line == m.line_c]; print(f'line unchanged {100*(m.line == m.line_c).mean():.0f}% of {len(m)}')
for c in ('prod', 'v3'):
    s = np.sign(same[c] - same.mkt); mv = s * (same.mkt_c - same.mkt) * 100; a = E.cboot(mv.values, same.game.values); q2 = m[m.line != m.line_c]; d = np.sign(q2[c] - q2.mkt) * np.sign(q2.line_c - q2.line); a2 = E.cboot((d > 0).values.astype(float), q2.game.values); print(f'{c:5s} market moved toward its side: {a[0]:+.2f} pts [{a[1]:+.2f}, {a[2]:+.2f}]; when the line moved it went its way {100*a2[0]:.0f}% [{100*a2[1]:.0f}, {100*a2[2]:.0f}]')
