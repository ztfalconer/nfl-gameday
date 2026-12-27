"""Leakage test: corrupt every outcome from a chosen week onward, rebuild all features, and require that no feature for that week (or earlier) changes."""
import sys, numpy as np, pandas as pd, features as F
D, G, s, w = sys.argv[1], sys.argv[2], 2025, 10
def make(bad):
    R = F.load(D, G, range(2023, 2026)); rng = np.random.default_rng(0)
    if bad:
        for k, c in (('st', ['attempts','completions','passing_yards','passing_epa','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','receiving_air_yards']), ('sn', ['offense_snaps','offense_pct']), ('team', ['plays','epa','succ','att','pyds','cmp','pepa','ratt','ryds','repa','rexp','proe','drives','pace']), ('G', ['home_score','away_score'])):
            d = R[k] = R[k].copy(); m = (d.season > s) | ((d.season == s) & (d.week >= w))
            for x in c: d[x] = d[x].astype(float); d.loc[m, x] = d.loc[m, x] * rng.uniform(1.5, 3, m.sum()) 
    T = F.team_table(R); return F.player_table(R, T)
a, b = make(False), make(True); k = ['game_id', 'team', 'player_id']; fs = sorted(set(sum(F.FEATS.values(), [])) | {'m17_ts', 'm17_cs', 'ew5_targets'}); sel = lambda x: x[(x.season < s) | ((x.season == s) & (x.week <= w))].set_index(k)[fs].sort_index()
a, b = sel(a), sel(b); assert a.index.equals(b.index); d = (a.fillna(-9) - b.fillna(-9)).abs().max(); bad = d[d > 1e-6]; print(len(a), 'rows,', len(fs), 'features;', 'LEAK: ' + str(bad.to_dict()) if len(bad) else 'no feature uses the game itself or later games'); sys.exit(len(bad) > 0)
