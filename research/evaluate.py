"""Scores every candidate on identical player-games: the frozen production model's own eligible list, players who took a snap.
Game-clustered bootstrap for every paired difference. Usage: python evaluate.py <feat.pkl> <oof.pkl> <prod.jsonl,...> <out.pkl>"""
import sys, pickle, numpy as np, pandas as pd, models as M, features as F
from dist import *
EPS = 1e-6
def crps(S, y, st): t = GRID[st]; return ((S - (y[:, None] >= t)) ** 2).sum(1) * STEP[st]
def at(S, t, st):  # survival at arbitrary integer thresholds by interpolation on the grid
    g = GRID[st]; return np.array([np.interp(a, g, s) for a, s in zip(t, S)])
def quant(S, q, st):
    g = GRID[st]; return np.array([np.interp(-(1 - q), -np.concatenate([[1], s]), np.concatenate([[0], g])) for s in S])
def ll(p, y): p = np.clip(p, .005, .995); return -(y * np.log(p) + (1 - y) * np.log(1 - p))
def ece(p, y, n=10):
    b = np.minimum((p * n).astype(int), n - 1); return sum(abs(p[b == i].mean() - y[b == i].mean()) * (b == i).mean() for i in range(n) if (b == i).any())
def cboot(d, g, B=2000, seed=1):
    """game-clustered bootstrap of a mean difference"""
    s = pd.DataFrame({'d': d, 'g': g}).groupby('g').d.agg(['sum', 'size']).values; r = np.random.default_rng(seed); i = r.integers(0, len(s), (B, len(s))); b = s[i, 0].sum(1) / s[i, 1].sum(1)
    return d.mean(), np.quantile(b, .025), np.quantile(b, .975), len(s)
def load_prod(files, espn):
    p = pd.concat([pd.read_json(f, lines=True, dtype={'gid': str, 'pid': str}) for f in files]); p['player_id'] = p.pid.map(espn); return p
def build(X, oof, prod, stat, stacks=True):
    o = oof[(oof.stat == stat) & oof.y.notna()].copy(); o['t'] = o.season * 100 + o.week; cols = [c for c in M.MEANS if c in o and o[c].notna().any()]
    ex = X[['game_id','player_id','sd_snap','l_snap','e_ypt','e_ypc','e_cr','gps','limited','quest','vac_ts','spread','total_line']]; o = o.merge(ex, on=['game_id','player_id'], how='left')
    for c in cols: o[c] = o[c].fillna(o[cols].mean(axis=1))
    # production eligible list with its complete distribution; fallback mapping is by game + player id
    p = prod[prod.stat == stat][['gid','player_id','mean','s','box','opp']].rename(columns={'mean': 'prod', 's': 'Sprod', 'opp': 'prod_opp'}); o = o.merge(p, on=['gid','player_id'], how='left')
    S, W = {}, []
    for (s, b), te in o[o.season >= 2023].groupby(['season', (o.week - 1) // 4]):
        past = o[o.t < te.t.min()]
        if stat != 'td' and stacks:
            w = M.stack(past, past.y.values, [c for c in cols if c not in ('hist17',)]); o.loc[te.index, 'ens'] = (te[w.index] * w).sum(axis=1); W.append(w.rename((s, b)))
    # ensemble needs its own past forecasts for its distribution: use in-window weights on the 2021-22 forecasts
    if stat != 'td':
        m0 = o.ens.isna(); w = W[0]; o.loc[m0, 'ens'] = (o.loc[m0, w.index] * w).sum(axis=1); cols = cols + ['ens']
    return o, cols, pd.DataFrame(W)
def score(o, cols, stat):
    g = GRID[stat]; cnt = stat == 'rec'; e = o[(o.season >= 2023) & (o.week >= 3) & o.Sprod.notna() & (o.played == 1)].copy(); D = {'prod': np.vstack(e.Sprod.values)}
    for c in cols: D[c] = np.empty((len(e), len(g)))
    for k in ('ens+vol', 'ens+param'): D[k] = np.empty((len(e), len(g)))
    pos = pd.Series(np.arange(len(e)), e.index)
    for _, te in e.groupby(['season', (e.week - 1) // 4]):
        past = o[o.t < te.t.min()]; j = pos[te.index].values; T = np.tile(g, (len(te), 1))
        for c in cols: D[c][j] = Kernel(past[c].values, past.y.values, cnt).sf(te[c].values, T)
        D['ens+vol'][j] = KernelVol(past.ens.values, past.y.values, past.sd_snap.values, cnt).sf(te.ens.values, T, te.sd_snap.values)
        D['ens+param'][j] = Param(past.ens.values, past.y.values, cnt).sf(te.ens.values, T)
    return e, D
if __name__ == '__main__':
    R, T, X = pickle.load(open(sys.argv[1], 'rb')); oof = pd.read_pickle(sys.argv[2]); prod = load_prod(sys.argv[3].split(','), R['espn']); res = {}
    for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
        o, cols, W = build(X, oof, prod, st); e, D = score(o, cols, st); y = e.y.values; ref = np.maximum(np.floor(.88 * (e.m17 if 'm17' in e else (e.hist17 + e.ewma) / 2).values), 0) + 1; res[st] = (e, D, W, ref); rows = []
        for k, S in D.items():
            m = e[k.split('+')[0]].values; r = dict(model=k, n=len(e), games=e.gid.nunique(), bias=(m - y).mean(), rmse=((m - y) ** 2).mean() ** .5, mae=abs(quant(S, .5, st) - y).mean(), crps=crps(S, y, st).mean())
            pr = np.concatenate([at(S, np.maximum(1, np.round(ref * z)), st) for z in (.6, 1, 1.5)]); yy = np.concatenate([(y >= np.maximum(1, np.round(ref * z))) for z in (.6, 1, 1.5)]).astype(float)
            lo, hi = quant(S, .1, st), quant(S, .9, st); a, b = quant(S, .25, st), quant(S, .75, st)
            r |= dict(brier=((pr - yy) ** 2).mean(), logloss=ll(pr, yy).mean(), ece=ece(pr, yy), cov80=((y >= np.floor(lo)) & (y <= np.ceil(hi))).mean(), cov50=((y >= np.floor(a)) & (y <= np.ceil(b))).mean())
            if k != 'prod': d, l, h, _ = cboot(crps(S, y, st) - crps(D['prod'], y, st), e.gid.values); r |= dict(dcrps=d / crps(D['prod'], y, st).mean() * 100, lo=l / crps(D['prod'], y, st).mean() * 100, hi=h / crps(D['prod'], y, st).mean() * 100)
            rows.append(r)
        res[st+'_t'] = pd.DataFrame(rows); print('\n==', st); print(res[st+'_t'].round(3).to_string(index=False)); print('stack weights', W.mean().round(2).to_dict())
    pickle.dump(res, open(sys.argv[4], 'wb'))
