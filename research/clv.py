"""Closing-line value measured properly: change in the vig-free probability of the bet between bet time and close.
When the line itself moved, the closing market is converted to a chance at the original line using the empirical outcome distribution.
Usage: python clv.py <bets.json> <oof.pkl> [frozen]"""
import json, sys, numpy as np, pandas as pd
from dist import Kernel
import evaluate as E
SM = {'rush.yds': 'rush_yds', 'rec.yds': 'rec_yds', 'rec.rec': 'rec', 'pass.yds': 'pass_yds'}; d1 = lambda a: 1 + a / 100 if a > 0 else 1 + 100 / abs(a)
def table(bets, K):
    out = []
    for b in bets:
        c = b.get('close')
        if not c or not c.get('verified') or b['stat'] not in SM or b.get('fairMarket') is None or c.get('otherPrice') is None: continue
        a, o = 1 / d1(c['price']), 1 / d1(c['otherPrice']); f = a / (a + o); k = K[SM[b['stat']]]; over = b['kind'] == 'over'; po = f if over else 1 - f; same = c['point'] == b['line']; p = f
        if not same:
            g = np.exp(np.linspace(np.log(.05), np.log(450), 240)); v = k.sf(g, np.full((240, 1), np.floor(c['point']) + 1.))[:, 0]; m = g[np.argmin(abs(v - po))]; q = k.sf(np.array([m, m]), np.array([[np.floor(b['line']) + 1.], [np.floor(c['point']) + 1.]]))[:, 0]; po2 = np.clip(po + q[0] - q[1], .01, .99); p = po2 if over else 1 - po2
        out.append(dict(gid=b['gid'], stat=b['stat'], config=b['config'], evAdj=b['evAdj'], same=same, fair_bet=b['fairMarket'], fair_close=p, move=p - b['fairMarket'], dec=d1(b['price']), ev_close=p * d1(b['price']) - 1, model=b['p']))
    return pd.DataFrame(out)
if __name__ == '__main__':
    oof = pd.read_pickle(sys.argv[2]); K = {}
    for s in SM.values(): o = oof[(oof.stat == s) & oof.y.notna()]; K[s] = Kernel(o.lgbm.values, o.y.values, s == 'rec')
    A = table(json.load(open(sys.argv[1])), K); M = A[(A.config == 'v2-2026-12-20a') & (A.evAdj > 0)]
    for n, d in (('main portfolio', M), ('all two-sided props', A), ('  model gap > 10 pts', A[A.model - A.fair_bet > .1])):
        for t, e in (('same line', d[d.same]), ('line moved', d[~d.same]), ('all', d)):
            if len(e) > 3: q = E.cboot(e.move.values * 100, e.gid.values); print(f'{n:22s} {t:10s} n {len(e):4d} games {q[3]:2d} | market moved toward the bet {q[0]:+.2f} pts [{q[1]:+.2f}, {q[2]:+.2f}] | EV at close {100*e.ev_close.mean():+.1f}% of which margin {100*(e.fair_bet*e.dec-1).mean():+.1f}%')
