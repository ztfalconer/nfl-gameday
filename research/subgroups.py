"""Exploratory only: did production's picks beat the vig-free market anywhere? Game-clustered p-values, Benjamini-Hochberg across all cuts."""
import sys, numpy as np, pandas as pd, evaluate as E
from scipy.stats import norm
A = pd.read_pickle(sys.argv[1]); A['ex'] = A.win - A.fairMarket; A['roi'] = np.where(A.win == 1, A.dec - 1, -1.); h = (pd.to_datetime(A.kickoff, format='ISO8601') - pd.to_datetime(A.ts, format='ISO8601')).dt.total_seconds() / 3600
C = {'category': A.st, 'side': A.kind, 'position': A.pos, 'games this season': pd.cut(A.gps, [-1, 5, 10, 20], labels=['0-5', '6-10', '11+']), 'role stability': pd.cut(A.sd_snap.rank(pct=True), [0, 1/3, 2/3, 1], labels=['steady', 'middle', 'volatile']), 'game total': pd.cut(A.total_line, [0, 42, 47, 70], labels=['<=42', '42-47', '>47']), 'spread size': pd.cut(A.spread.abs(), [-1, 3, 7, 30], labels=['0-3', '3.5-7', '7+']), 'stated chance': pd.cut(A.p, [0, .55, .6, .7, 1]), 'forecast spread (sd/mean)': pd.cut((A.sd.astype(float) / A['mean'].astype(float)).rank(pct=True), [0, 1/3, 2/3, 1], labels=['low', 'mid', 'high']), 'hours before kickoff': pd.cut(h, [0, 6, 20, 48])}
r = []
for n, c in C.items():
    for v, d in A.groupby(c, observed=True):
        if len(d) < 25: continue
        g = d.groupby('gid').ex.agg(['sum', 'size']); m = d.ex.mean(); se = np.sqrt(((g['sum'] - m * g['size']) ** 2).sum()) / len(d) * np.sqrt(len(g) / max(len(g) - 1, 1)); r.append((n, str(v), len(d), len(g), 100 * m, 100 * d.roi.mean(), 2 * norm.sf(abs(m / se))))
t = pd.DataFrame(r, columns=['cut', 'group', 'bets', 'games', 'hit minus market (pts)', 'ROI %', 'p']).sort_values('p'); k = len(t); t['q (BH)'] = (t.p * k / np.arange(1, k + 1))[::-1].cummin()[::-1].clip(upper=1); print(k, 'subgroups tested; surviving correction at 10%:', (t['q (BH)'] < .1).sum()); print(t.round(3).to_string(index=False)); t.to_csv(sys.argv[2], index=False)
