"""Phase 1: where the production model's error comes from. Usage: python diagnose.py <feat> <oof> <prods> <bets.json> <mkt.pkl>"""
import sys, json, pickle, numpy as np, pandas as pd, evaluate as E, models as M, features as F
from dist import *
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
a = sys.argv[1:]; R, T, X = pickle.load(open(a[0], 'rb')); oof = pd.read_pickle(a[1]); prod = E.load_prod(a[2].split(','), R['espn'])
print('--- 1. bias of production by season (forecast minus actual, players who took a snap)')
Z = {}
for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
    o, c, W = E.build(X, oof, prod, st); Z[st] = o; e = o[(o.week >= 3) & o['prod'].notna() & (o.played == 1) & (o.season >= 2023)]; print(st, (e['prod'] - e.y).groupby(e.season).mean().round(2).to_dict(), '| took a snap but no box-score line: %.1f%%, production expected %.2f, got 0' % (100 * (e.box == False).mean(), e[e.box == False]['prod'].mean()))
print('--- 2. error sources: CRPS after fixing one part of production at a time (2023-26)')
OPP = {'rush_yds': 'y_car', 'rec_yds': 'y_tgt', 'rec': 'y_tgt', 'pass_yds': 'y_att'}
for st, o in Z.items():
    o['peff'] = o['prod'] / o.prod_opp.clip(lower=.05); o['seff'] = o.struct / o.opp.clip(lower=.05); o['A'] = o['prod']; o['B'] = o.opp * o.peff; o['C'] = o.prod_opp * o.seff; o['D'] = o.struct
    e = o[(o.season >= 2024) & (o.week >= 3) & o['prod'].notna() & (o.played == 1)]; past = o[(o.season < 2024) & o['prod'].notna() & (o.played == 1) & (o.week >= 3)]; y = e.y.values; G = np.tile(GRID[st], (len(e), 1)); base = E.crps(np.vstack(e.Sprod), y, st).mean(); r = {}
    for k, n in (('A', 'fix distribution only'), ('B', '+ better workload'), ('C', '+ better efficiency (not workload)'), ('D', '+ both'), ('ens', 'full V3 ensemble')): r[n] = round(100 * (E.crps(Kernel(past[k].values, past.y.values, st == 'rec').sf(e[k].values, G), y, st).mean() / base - 1), 2)
    q = X[['game_id','player_id',OPP[st]]]; m = e.merge(q, on=['game_id','player_id']); print(st, 'CRPS change vs production %:', r, '| workload MAE prod %.2f v3 %.2f' % ((m.prod_opp - m[OPP[st]]).abs().mean(), (m.opp - m[OPP[st]]).abs().mean()))
print('--- 3. situations: production bias and RMSE vs V3')
for st in ('rush_yds', 'rec_yds'):
    o = Z[st]; e = o[(o.season >= 2023) & (o.week >= 3) & o['prod'].notna() & (o.played == 1)].merge(X[['game_id','player_id','qb_change','vac_same','limited','sd_snap','last_snap','l_snap']], on=['game_id','player_id'], suffixes=('', '_'))
    e = e.assign(role_up=e.last_snap - e.l_snap_ > .15, role_dn=e.last_snap - e.l_snap_ < -.15, vac=e.vac_same > .12, qbc=e.qb_change == 1, lim=e.limited_ == 1, few=e.gps < 5)
    for n in ('vac', 'role_up', 'role_dn', 'qbc', 'lim', 'few'): d = e[e[n]]; print('  ', st, n, 'n', len(d), 'prod bias %.2f v3 bias %.2f | RMSE %.2f vs %.2f' % ((d['prod'] - d.y).mean(), (d.ens - d.y).mean(), ((d['prod'] - d.y) ** 2).mean() ** .5, ((d.ens - d.y) ** 2).mean() ** .5))
print('--- 4. overconfidence of the served pick: production probability vs outcome on the sportsbook line')
A = pd.read_pickle(a[4]); x = np.log(A.p / (1 - A.p)); m = LogisticRegression(C=1e6).fit(np.c_[x], A.win); print('logistic slope of production pick (1 = calibrated, 0 = no information): %.2f' % m.coef_[0][0], '| stated %.3f hit %.3f market %.3f' % (A.p.mean(), A.win.mean(), A.fairMarket.mean()))
b = pd.DataFrame(json.load(open(a[3]))); b['res'] = b.settle.map(lambda s: s and s['result']); b['pnl'] = b.settle.map(lambda s: s and s['pnl'] / 100); d = b[(b.config == 'v2-2026-12-20a') & (b.evAdj > 0) & ~((b.stat == 'td') & (b.price >= 500)) & ~b.market.isin(['ML', 'SPR', 'TOT']) & b.res.isin(['win', 'loss'])].copy()
dd = E.dec(d.price) if hasattr(E, 'dec') else np.where(d.price > 0, 1 + d.price / 100, 1 + 100 / d.price.abs()); f = d.fairMarket.astype(float); rng = np.random.default_rng(1); sim = np.array([np.where(rng.random(len(d)) < f, dd - 1, -1).mean() for _ in range(20000)])
print('main portfolio: ROI %.1f%% | model promised %+.1f%% (raw), %+.1f%% (35/65) | expected if the market is right %.1f%% | chance of %.1f%% or worse by luck alone %.0f%%' % (100*d.pnl.mean(), 100*(d.pModel*dd-1).mean(), 100*d.evAdj.mean(), 100*(f*dd-1).mean(), 100*d.pnl.mean(), 100*(sim <= d.pnl.mean()).mean()))
q = E.cboot(d.pnl.astype(float).values, d.gid.values); print('  game-clustered 95%% interval [%.1f, %.1f], games %d' % (100*q[1], 100*q[2], q[3]))
print('--- 5. calibration layers (walk-forward by season, 2024-26; log loss at three market-like thresholds)')
for st, o in Z.items():
    e, D = E.score(o, ['ens'], st); y = e.y.values; ref = np.maximum(np.floor(.88 * (e.hist17 + e.ewma) / 2).values, 0) + 1; r = {}
    for k in ('prod', 'ens'):
        P = np.concatenate([E.at(D[k], np.maximum(1, np.round(ref * z)), st) for z in (.6, 1, 1.5)]); Y = np.concatenate([(y >= np.maximum(1, np.round(ref * z))) for z in (.6, 1, 1.5)]).astype(int); s = np.tile(e.season.values, 3); po = np.tile(e.pos.values, 3); lg = np.log(P / (1 - P)); o1, o2, o3 = P.copy(), P.copy(), P.copy()
        for yr in (2024, 2025, 2026):
            i, j = s < yr, s == yr; c = LogisticRegression(C=1e6).fit(np.c_[lg[i]], Y[i]); o1[j] = c.predict_proba(np.c_[lg[j]])[:, 1]; o2[j] = IsotonicRegression(out_of_bounds='clip', y_min=.01, y_max=.99).fit(P[i], Y[i]).predict(P[j])
            z = lambda w: np.c_[lg[w], *[(po[w] == p) * v for p in ('RB', 'WR', 'TE', 'QB') for v in (np.ones(w.sum()), lg[w])]]; o3[j] = LogisticRegression(C=.05, max_iter=500).fit(z(i), Y[i]).predict_proba(z(j))[:, 1]
        t = s >= 2024; r[k] = {n: (round(E.ll(v[t], Y[t]).mean(), 4), round(E.ece(v[t], Y[t]), 3)) for n, v in (('raw', P), ('logistic', o1), ('isotonic', o2), ('hierarchical', o3))}
    print(st, r)
