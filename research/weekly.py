"""Rebuilds this season's leakage-free forecasts for the weekly market test. Usage: python weekly.py features|past|now <work dir>
Files in <work dir>: nv/ (nflverse + games.csv). 'past' is slow and cached; it never changes within a season."""
import sys, os, json, pickle, pandas as pd, features as F, walk, models as M
from concurrent.futures import ProcessPoolExecutor
LATE = ['spread', 'total_line', 'imp', 'wind_', 'temp_', 'qb_change', 'qb_epa', 'qb_att']; ST = [s for s in M.Y]
def one(a):
    f, y, strict, post = a; R, T, X = pickle.load(open(f, 'rb'))
    if strict: X = X.copy(); X[LATE] = 0.
    return walk.run(X, [s for s in ST if s != 'td'] if strict else ST, [y], post=post)
if __name__ == '__main__':
    mode, d = sys.argv[1:3]; f = f'{d}/feat.pkl'
    if mode == 'features':
        R = F.load(f'{d}/nv', f'{d}/nv/games.csv', range(2019, 2027)); T = F.team_table(R); pickle.dump((R, T, F.player_table(R, T)), open(f, 'wb')); g = pd.read_csv(f'{d}/nv/games.csv', low_memory=False); g = g[(g.season >= 2019) & g.spread_line.notna() & g.total_line.notna() & g.espn.notna()]
        json.dump({str(int(r.espn)): dict(home=(r.total_line + r.spread_line) / 2, away=(r.total_line - r.spread_line) / 2) for r in g.itertuples()}, open(f'{d}/lines.json', 'w'))
    else:
        ys = range(2021, 2026) if mode == 'past' else [2026]; job = [(f, y, s, mode == 'now') for s in (False, True) for y in ys]
        with ProcessPoolExecutor(4 if mode == 'past' else 2) as ex: r = list(ex.map(one, job))
        os.makedirs(f'{d}/past', exist_ok=True); n = len(list(ys))
        for tag, z in (('oof', r[:n]), ('strict', r[n:])):
            z = pd.concat(z)
            if mode == 'past': z.to_pickle(f'{d}/past/{tag}.pkl')
            else: pd.concat([pd.read_pickle(f'{d}/past/{tag}.pkl'), z], ignore_index=True).to_pickle(f'{d}/{tag}.pkl')
            print(mode, tag, len(z), 'last week', z.week.max(), flush=True)
