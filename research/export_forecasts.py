"""Compact file of leakage-free 2026 forecasts (production and V3) with outcomes, for scoring against prices held elsewhere.
Usage: python export_forecasts.py <feat> <oof> <prods> <out.json.gz>"""
import sys, gzip, json, pickle, numpy as np, pandas as pd, evaluate as E
from dist import *
a = sys.argv[1:]; R, T, X = pickle.load(open(a[0], 'rb')); oof = pd.read_pickle(a[1]); prod = E.load_prod(a[2].split(','), R['espn']); nm = R['st'].drop_duplicates('player_id', keep='last').set_index('player_id').player_display_name; out = []
for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
    o, c, W = E.build(X, oof, prod, st); e = o[((o.season == 2026) & (o.week >= 3)) | ((o.season == 2025) & (o.week == 18))]; e = e[e.Sprod.notna() & (e.played == 1)]
    for _, te in e.groupby(['season', (e.week - 1) // 4]):
        past = o[o.t < te.t.min()]; S = Kernel(past.ens.values, past.y.values, st == 'rec').sf(te.ens.values, np.tile(GRID[st], (len(te), 1)))
        for r, s in zip(te.itertuples(), S): out.append([r.game_id, int(r.season), int(r.week), nm.get(r.player_id), r.pos, st, float(r.y), round(float(r.prod), 2), round(float(r.ens), 2), [round(float(x), 4) for x in r.Sprod], [round(float(x), 4) for x in s], int(r.gps), None if pd.isna(r.sd_snap) else round(float(r.sd_snap), 3), None if pd.isna(r.total_line) else float(r.total_line)])
json.dump(out, gzip.open(a[3], 'wt')); print(len(out), 'forecasts', len({x[0] for x in out}), 'games')
