"""V3 candidate models. Each returns a mean forecast; distributions are built separately (see dist.py) so that
model comparisons are not confounded with distribution choices. All fits see only rows dated before the forecast week."""
import numpy as np, pandas as pd, warnings
import lightgbm as lgb, xgboost as xgb
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer
from scipy.optimize import nnls
import features as F
warnings.filterwarnings('ignore')
Y = {'rush_yds':'y_rush_yds','rec_yds':'y_rec_yds','rec':'y_rec','pass_yds':'y_pass_yds','td':'y_td'}
RAW = {'rush_yds':'rushing_yards','rec_yds':'receiving_yards','rec':'receptions','pass_yds':'passing_yards','td':'y_td'}
def pool(X, stat):
    if stat == 'pass_yds': return X[(X.pos == 'QB') & ((X.l_as_.fillna(0) > .3) | (X.snap > .5))]
    if stat == 'rush_yds': return X[(X.pos.isin(['RB', 'QB'])) | (X.l_carries.fillna(0) > .3)]
    if stat in ('rec_yds', 'rec'): return X[X.pos != 'QB']
    return X
P = dict(learning_rate=.03, num_leaves=15, min_child_samples=80, subsample=.8, subsample_freq=1, colsample_bytree=.5, reg_lambda=10, n_estimators=280, n_jobs=1, verbose=-1, random_state=7)
def gbm(tr, te, feats, y, obj='tweedie', w=None, **k):
    kw = {**P, **k, 'objective': obj}
    if obj == 'tweedie': kw['tweedie_variance_power'] = 1.3
    yy = tr[y].values.astype(float); yy = np.maximum(yy, 0) if obj in ('tweedie', 'poisson') else yy
    return lgb.LGBMRegressor(**kw).fit(tr[feats], yy, sample_weight=w).predict(te[feats])
def xgbm(tr, te, feats, y):
    m = xgb.XGBRegressor(objective='reg:tweedie', tweedie_variance_power=1.3, learning_rate=.04, max_depth=4, min_child_weight=60, subsample=.8, colsample_bytree=.5, reg_lambda=10, n_estimators=230, n_jobs=1, random_state=7, tree_method='hist')
    return m.fit(tr[feats], np.maximum(tr[y].astype(float), 0)).predict(te[feats])
def ridge(tr, te, feats, y, w=None):
    m = make_pipeline(SimpleImputer(strategy='median', keep_empty_features=True), StandardScaler(), RidgeCV(alphas=[10, 100, 1000, 5000]))
    m.fit(tr[feats], tr[y].astype(float), **({} if w is None else {'ridgecv__sample_weight': w})); return m.predict(te[feats])

TV = F.TEAMF + F.DEFF[:10] + F.QBF + F.ENV + F.MKT + ['ol_out', 'qb_change', 'vac_ts', 'vac_cs']
def team_volume(tr, te):
    """team plays, pass attempts and rush attempts (independent models), one row per team-game"""
    a = tr.drop_duplicates(['game_id', 'team']); b = te.drop_duplicates(['game_id', 'team']); out = b[['game_id', 'team']].copy()
    a = a[a.att.notna() & a.o_plays.notna()]
    for y in ('plays', 'att', 'ratt'):
        out['v_'+y] = .5 * ridge(a, b, TV, y) + .5 * gbm(a, b, TV, y, 'regression', n_estimators=150, min_child_samples=40, num_leaves=7)
        out['w_'+y] = ridge(a, b, TV, y); out['g_'+y] = gbm(a, b, TV, y, 'regression', n_estimators=150, min_child_samples=40, num_leaves=7)
    return te[['game_id', 'team']].merge(out, on=['game_id', 'team'], how='left').set_index(te.index).drop(columns=['game_id', 'team'])
SH = F.USE + ['s_targets','l_targets','s_carries','l_carries','m17_ts','m17_cs','dp_ts','spread','total_line','qb_change','quest','limited','vac_ts','vac_cs','vac_same','vcs_RB','l_rz_t','l_rz_c','e_adot','d_prate_'] 
SH = [c for c in SH if c != 'd_prate_']
def structural(tr, te, stat, vol):
    """opportunity x efficiency: team volume x player share x (catch rate x yards per reception | yards per carry), each its own model"""
    o = pd.DataFrame(index=te.index)
    if stat in ('rec', 'rec_yds'):
        a = tr[tr.att > 0]; o['share'] = gbm(a, te, SH, 'ts', 'tweedie'); o['opp'] = o.share * vol.v_att
        c = tr[tr.targets > 0].copy(); c['cr_'] = c.receptions / c.targets; fe = ['e_cr','e_adot','e_ypt','pos_RB','pos_WR','pos_TE','l_snap','d_cr','d_ypa','dp_ypa','qb_epa','o_cr','o_ypa','wind_','total_line','spread','l_targets']
        o['cr'] = np.clip(.5 * gbm(c, te, fe, 'cr_', 'regression', w=c.targets, n_estimators=120, num_leaves=7) + .5 * ridge(c, te, fe, 'cr_', w=c.targets), .3, .95)
        r = c[c.receptions > 0].copy(); r['ypr'] = r.receiving_yards / r.receptions
        o['ypr'] = np.clip(.5 * gbm(r, te, fe, 'ypr', 'regression', w=r.receptions, n_estimators=120, num_leaves=7) + .5 * ridge(r, te, fe, 'ypr', w=r.receptions), 3, 22)
        o['mean'] = o.opp * o.cr * (o.ypr if stat == 'rec_yds' else 1)
    elif stat == 'rush_yds':
        a = tr[tr.ratt > 0]; o['share'] = gbm(a, te, SH, 'cs', 'tweedie'); o['opp'] = o.share * vol.v_ratt
        c = tr[tr.carries > 0].copy(); c['ypc_'] = c.rushing_yards / c.carries; fe = ['e_ypc','pos_QB','pos_RB','l_carries','l_snap','d_ypc','d_repa','o_ypc','o_repa','o_rexp','ol_out','spread','total_line','qb_epa'] ; fe = [f for f in fe if f in tr]
        o['ypc'] = np.clip(.5 * gbm(c, te, fe, 'ypc_', 'regression', w=c.carries, n_estimators=120, num_leaves=7) + .5 * ridge(c, te, fe, 'ypc_', w=c.carries), 1, 9); o['mean'] = o.opp * o.ypc
    elif stat == 'pass_yds':
        a = tr[tr.att > 0]; o['share'] = np.clip(gbm(a, te, F.PASSF + ['last_snap','gp','gap','quest','limited'], 'as_', 'regression', n_estimators=150), 0, 1); o['opp'] = o.share * vol.v_att
        c = tr[tr.attempts >= 5].copy(); c['ya'] = c.passing_yards / c.attempts; fe = ['e_ypatt','qb_epa','o_ypa','o_pepa','d_ypa','d_pepa','wind_','dome','total_line','spread','vac_ts','ol_out']
        o['ypa'] = np.clip(ridge(c, te, fe, 'ya', w=c.attempts), 4, 10); o['mean'] = o.opp * o.ypa
    return o
def hier(tr, te, stat, vol):
    """empirical-Bayes hierarchy: player rate -> position-and-snap-share prior, prior strength chosen by likelihood on training data only"""
    num, den, tm = {'rec_yds': ('targets', 'att', 'v_att'), 'rec': ('targets', 'att', 'v_att'), 'rush_yds': ('carries', 'ratt', 'v_ratt'), 'pass_yds': ('attempts', 'att', 'v_att')}[stat]
    sh = {'targets': 'ts', 'carries': 'cs', 'attempts': 'as_'}[num]
    def prior(a, b): # position x snap-share prior mean
        out = np.zeros(len(b))
        for p in b.pos.unique():
            x = a[(a.pos == p) & a.s_snap.notna()]; c = np.polyfit(x.s_snap, x[sh].fillna(0), 2) if len(x) > 50 else [0, 0, x[sh].mean() if len(x) else 0]
            m = (b.pos == p).values; out[m] = np.clip(np.polyval(c, b.s_snap.fillna(.1).values[m]), 0, 1)
        return out
    pt, pe = prior(tr, tr), prior(tr, te); nt = np.minimum(tr.gp, 12); ne = np.minimum(te.gp, 12); best = None
    y = tr[sh].fillna(0).values
    for hl in ('s_', 'ew5_', 'l_'):
        col = hl + sh
        if col not in tr: continue
        for K in (0, .5, 1, 2, 4, 8):
            q = (nt * tr[col].fillna(0) + K * pt) / (nt + K).clip(lower=1e-9); e = ((q - y) ** 2).mean()
            if best is None or e < best[0]: best = (e, col, K)
    _, col, K = best; share = (ne * te[col].fillna(0) + K * pe) / np.maximum(ne + K, 1e-9); opp = share * vol[tm]
    adj = {'rec_yds': te.e_ypt * (1 + (te.d_ypa.fillna(0) * .5) / 7), 'rec': te.e_cr, 'rush_yds': te.e_ypc * (1 + te.d_ypc.fillna(0) * .5 / 4.3), 'pass_yds': te.e_ypatt * (1 + te.d_ypa.fillna(0) * .5 / 7)}[stat]
    return opp * adj
def all_means(tr, te, stat, vol=None, drop=()):
    f = [c for c in F.FEATS[stat] if c not in drop]; y = Y[stat]; o = pd.DataFrame(index=te.index)
    o['hist17'] = te['m17_'+RAW[stat]]; o['ewma'] = te['ew5_'+RAW[stat]]; o['ridge'] = np.maximum(ridge(tr, te, f, y), 0)
    o['lgbm'] = gbm(tr, te, f, y, 'poisson' if stat in ('rec', 'td') else 'tweedie'); o['xgb'] = xgbm(tr, te, f, y)
    if stat != 'td':
        o['hier'] = hier(tr, te, stat, vol); s = structural(tr, te, stat, vol); o['struct'] = s['mean']; o['opp'] = s.opp
    return o
MEANS = ['hist17', 'ewma', 'ridge', 'hier', 'lgbm', 'xgb', 'struct']
def stack(past, y, cols):
    """non-negative weights learned on earlier out-of-sample forecasts only"""
    A = past[cols].fillna(0).values; s = np.sqrt(np.maximum(past[cols].mean(axis=1).values, .5)) ; w, _ = nnls(A / s[:, None], y / s)
    return pd.Series(w, cols)
