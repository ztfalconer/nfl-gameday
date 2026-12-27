"""Spreads, totals and moneylines: walk-forward team model against real closing prices (nflverse schedules, 2021-26)."""
import sys, pickle, numpy as np, pandas as pd, features as F, models as M, evaluate as E
from scipy.stats import norm
R, T, X = pickle.load(open(sys.argv[1], 'rb')); f = F.TEAMF + ['o_epa','o_succ','d_epa'] + F.DEFF[:10] + F.QBF + F.ENV + ['ol_out','vac_ts','vac_cs']; f = [c for c in f if c in T or c in ('ol_out','vac_ts','vac_cs')]
T = T.merge(X.drop_duplicates(['game_id','team'])[['game_id','team','ol_out','vac_ts','vac_cs']], on=['game_id','team'], how='left'); H = T[T.home >= 0].drop_duplicates('game_id'); A = T[['game_id','team']+f]
H = H.merge(A.rename(columns={c: 'x_'+c for c in f}).rename(columns={'team': 'opp'}), on=['game_id','opp']); fs = f + ['x_'+c for c in f if c not in ('dome','wind_','temp_')]
H['margin'] = H.pf - H.pa; H['tot'] = H.pf + H.pa; H['t'] = H.season * 100 + H.week; out = []
for s in range(2021, 2027):
    for a in range(1, 19, 4):
        te = H[(H.season == s) & H.week.between(a, a+3) & H.margin.notna()]; tr = H[(H.t < s*100+a) & H.margin.notna() & H.o_plays.notna()]
        if len(te): out.append(te.assign(pm=.5*M.ridge(tr, te, fs, 'margin')+.5*M.gbm(tr, te, fs, 'margin', 'regression', n_estimators=120, num_leaves=7, min_child_samples=40), pt=.5*M.ridge(tr, te, fs, 'tot')+.5*M.gbm(tr, te, fs, 'tot', 'regression', n_estimators=120, num_leaves=7, min_child_samples=40)))
o = pd.concat(out).merge(R['G'][['game_id','home_team','home_moneyline','away_moneyline','home_spread_odds','away_spread_odds','over_odds','under_odds']], on='game_id'); o = o[(o.week >= 3) & (o.team == o.home_team)]; dec = lambda a: np.where(a > 0, 1 + a/100, 1 + 100/np.abs(a))
print('games', len(o)); print('margin MAE model %.2f market %.2f | total MAE model %.2f market %.2f' % ((o.pm-o.margin).abs().mean(), (o.spread-o.margin).abs().mean(), (o.pt-o.tot).abs().mean(), (o.total_line-o.tot).abs().mean()))
r = {}
for n, m, l, y in (('spread', 'pm', 'spread', 'margin'), ('total', 'pt', 'total_line', 'tot')):
    w = np.linalg.lstsq(np.c_[(o[m]-o[l])], o[y]-o[l], rcond=None)[0][0]; se = (o[y]-o[l]).std() / np.sqrt(((o[m]-o[l])**2).sum()); print(n, 'share of the model-vs-market gap that comes true: %.2f (se %.2f)' % (w, se))
    for th in (0, 2, 4):
        e = o[(o[m]-o[l]).abs() > th]; side = np.sign(e[m]-e[l]); res = np.sign(e[y]-e[l]) * side; px = np.where(side > 0, dec(e.home_spread_odds if n == 'spread' else e.over_odds), dec(e.away_spread_odds if n == 'spread' else e.under_odds)); pnl = np.where(res > 0, px-1, np.where(res < 0, -1, 0)); q = E.cboot(pnl, e.game_id.values); r[(n, th)] = q; print('  gap>%d: n %d, hit %.1f%%, ROI %.1f%% [%.1f, %.1f]' % (th, len(e), 100*(res > 0).sum()/(res != 0).sum(), 100*q[0], 100*q[1], 100*q[2]))
ih, ia = 1/dec(o.home_moneyline), 1/dec(o.away_moneyline); pk = ih/(ih+ia); pmod = norm.cdf(o.pm/13); y = (o.margin > 0).astype(float); print('winner Brier model %.4f market %.4f' % (((pmod-y)**2).mean(), ((pk-y)**2).mean()), E.cboot(((pmod-y)**2-(pk-y)**2).values, o.game_id.values))
side = pmod*dec(o.home_moneyline)-1 > (1-pmod)*dec(o.away_moneyline)-1; ev = np.where(side, pmod*dec(o.home_moneyline)-1, (1-pmod)*dec(o.away_moneyline)-1); pnl = np.where(side, np.where(y == 1, dec(o.home_moneyline)-1, -1), np.where(y == 0, dec(o.away_moneyline)-1, -1)); k = ev > .03; print('moneyline +EV>3%%: n %d ROI %.1f%% [%.1f, %.1f]' % ((k.sum(),)+tuple(100*v for v in E.cboot(pnl[k], o.game_id.values[k])[:3])))
o[['game_id','season','week','pm','pt','spread','total_line','margin','tot']].to_pickle(sys.argv[2])
