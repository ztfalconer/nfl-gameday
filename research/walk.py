"""Walk-forward out-of-sample means for every candidate (refit every 4 weeks on all earlier games). Usage: python walk.py <feat.pkl> <out.pkl> [stat ...]"""
import sys, pickle, time, numpy as np, pandas as pd, features as F, models as M
def run(X, stats, seasons, drop=(), only=None, post=False):
    out = []
    X = X[X.gp.gt(0) & X.game_type.ne('SKIP')]; X = X.assign(t=X.season * 100 + X.week)
    for s in seasons:
        for a in range(1, 23 if post else 19, 4):
            te0 = X[(X.season == s) & X.week.between(a, a + 3) & (post | (X.game_type == 'REG'))]; tr0 = X[(X.t < s * 100 + a) & (X.played == 1)]
            if not len(te0): continue
            vol = M.team_volume(tr0, te0)
            for st in stats:
                tr, te = M.pool(tr0, st), M.pool(te0, st)
                if only: o = pd.DataFrame({'lgbm': M.gbm(tr, te, [c for c in F.FEATS[st] if c not in drop], M.Y[st], 'poisson' if st in ('rec', 'td') else 'tweedie')}, index=te.index)
                else: o = M.all_means(tr, te, st, vol.loc[te.index])
                o['stat'] = st; o['y'] = te[M.Y[st]]; out.append(pd.concat([te[['game_id','gid','season','week','team','player_id','pos','gp','played','snap']], vol.loc[te.index], o], axis=1))
    return pd.concat(out)
if __name__ == '__main__':
    t = time.time(); R, T, X = pickle.load(open(sys.argv[1], 'rb')); r = run(X, sys.argv[3:] or list(M.Y), range(2021, 2027)); r.to_pickle(sys.argv[2]); print(len(r), round(time.time() - t))
