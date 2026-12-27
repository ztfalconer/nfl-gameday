"""Writes frozen_v3.json: stacking weights and outcome distributions learned from all out-of-sample forecasts so far.
Run once per V3 version. After freezing, only the mean models are refit weekly on new games (same settings).
Usage: python freeze.py <oof.pkl> <version> <last completed season*100+week used>"""
import sys, json, numpy as np, pandas as pd, models as M
from dist import Kernel
from sklearn.linear_model import LogisticRegression
oof = pd.read_pickle(sys.argv[1]); out = {'version': sys.argv[2], 'trained_through': int(sys.argv[3]), 'market_adjust_weight': 0.15, 'stats': {}}
for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
    o = oof[(oof.stat == st) & oof.y.notna() & (oof.season * 100 + oof.week <= int(sys.argv[3]))]; c = [x for x in M.MEANS if x != 'hist17']; o = o.copy()
    for x in c: o[x] = o[x].fillna(o[c].mean(axis=1))
    w = M.stack(o, o.y.values, c); m = (o[w.index] * w).sum(axis=1).values; K = Kernel(m, o.y.values, st == 'rec'); out['stats'][st] = {'weights': {k: round(v, 5) for k, v in w.items()}, 'n': len(o), 'g': K.g.round(6).tolist(), 'k': np.round(K.k, 4).tolist(), 'S': K.S.round(5).tolist()}
o = oof[(oof.stat == 'td') & oof.y.notna() & (oof.season * 100 + oof.week <= int(sys.argv[3]))]; p = 1 - np.exp(-((o.lgbm + o.xgb) / 2).clip(lower=.002)); L = np.log(p / (1 - p)); m = LogisticRegression(C=1e6).fit(np.c_[L], (o.y > 0).astype(int)); out['stats']['td'] = {'weights': {'lgbm': .5, 'xgb': .5}, 'n': len(o), 'a': float(m.intercept_[0]), 'b': float(m.coef_[0][0])}
json.dump(out, open('frozen_v3.json', 'w')); print({k: (v['weights'], v['n']) for k, v in out['stats'].items()}, out['stats']['td'])
