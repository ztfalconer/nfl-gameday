"""Outcomes and leakage-free V3 forecasts (as built, and without late information) for every 2026 player who took a snap.
Usage: python export_all.py <feat> <oof> <oof_strict> <prods> <out.json.gz>"""
import sys, gzip, json, pickle, numpy as np, pandas as pd, evaluate as E
from dist import *
a = sys.argv[1:]; R, T, X = pickle.load(open(a[0], 'rb')); prod = E.load_prod(a[3].split(','), R['espn']); nm = R['st'].drop_duplicates('player_id', keep='last').set_index('player_id').player_display_name; nm = R['ro'].dropna(subset=['gsis_id']).drop_duplicates('gsis_id', keep='last').set_index('gsis_id').full_name.combine_first(nm).to_dict() | nm.to_dict(); res = {}
for tag, f in (('v3', a[1]), ('v3s', a[2])):
    oof = pd.read_pickle(f)
    for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
        o, _, _ = E.build(X, oof, prod, st); e = o[(o.season == 2026) & (o.week >= 3) & (o.played == 1) & o.ens.notna()]
        for _, te in e.groupby((e.week - 1) // 4):
            past = o[(o.t < te.t.min()) & o.ens.notna()]; S = Kernel(past.ens.values, past.y.values, st == 'rec').sf(te.ens.values, np.tile(GRID[st], (len(te), 1)))
            for r, s in zip(te.itertuples(), S): res.setdefault((r.game_id, r.player_id, st), dict(y=float(r.y), week=int(r.week), pos=r.pos))[tag] = [round(float(x), 4) for x in s]
o = X[(X.season == 2026) & (X.week >= 3) & (X.played == 1)]
for r in o.itertuples():
    for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds', 'td'): res.setdefault((r.game_id, r.player_id, st), dict(y=float(getattr(r, 'y_' + st)), week=int(r.week), pos=r.pos))
oof = pd.read_pickle('oof.pkl') if len(a) < 6 else pd.read_pickle(a[5]); q, _, _ = E.build(X, oof, prod, 'td'); c = 'ens' if 'ens' in q else 'lgbm'
for r in q[(q.season == 2026) & (q.week >= 3)].itertuples():
    k = (r.game_id, r.player_id, 'td')
    if k in res and pd.notna(getattr(r, c)): res[k]['v3'] = round(float(np.clip(getattr(r, c), .001, .99)), 4)
json.dump([[g, nm.get(p), s, v] for (g, p, s), v in res.items() if nm.get(p)], gzip.open(a[4], 'wt')); print('unnamed', len({k[1] for k in res if not nm.get(k[1])}), len(res), 'player-stats', len({k[0] for k in res}), 'games', {t: sum(t in v for v in res.values()) for t in ('v3', 'v3s')})
