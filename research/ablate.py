"""Value of each data source: refit the tree model without one group and measure the change in out-of-sample error (2023-26, week 3+)."""
import sys, pickle, numpy as np, pandas as pd, features as F, walk, evaluate as E
R, T, X = pickle.load(open(sys.argv[1], 'rb')); ST = ['rush_yds', 'rec_yds', 'rec', 'pass_yds', 'td']; res = {}
def go(drop): 
    r = walk.run(X, ST, range(2023, 2027), drop=drop, only=True); return r[(r.week >= 3) & r.y.notna() & (r.lgbm > .02)]
b = go(()); k = ['game_id', 'player_id', 'stat']
for n, g in F.GROUPS.items():
    m = b[k+['gid','y','lgbm']].merge(go(g)[k+['lgbm']], on=k, suffixes=('', '_x'))
    for s, d in m.groupby('stat'): 
        dd = (d.lgbm_x - d.y) ** 2 - (d.lgbm - d.y) ** 2; res[(n, s)] = tuple(100 * v / ((d.lgbm - d.y) ** 2).mean() for v in E.cboot(dd.values, d.gid.values, 600)[:3])
    print(n, {s: '%.2f%% [%.2f, %.2f]' % res[(n, s)] for s in ST if (n, s) in res}, flush=True)
pickle.dump(res, open(sys.argv[2], 'wb'))
