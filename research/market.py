"""V3 and production against real recorded prop prices (ledger). Same players, lines, side and timestamp for every model.
Usage: python market.py <feat.pkl> <oof.pkl> <prod.jsonl,..> <ledger dir> <out.pkl>"""
import sys, json, pickle, numpy as np, pandas as pd, evaluate as E, models as M
from dist import *
dec = lambda a: np.where(a > 0, 1 + a / 100, 1 + 100 / np.abs(a))
def ledger(D, espn):
    p = pd.read_json(f'{D}/predictions-2026.jsonl', lines=True, dtype={'gid': str, 'pid': str}); s = pd.read_json(f'{D}/settlements.jsonl', lines=True).drop_duplicates('id', keep='last')
    p = p[(p.model == 'v2') & p.price.notna() & (p.market.isin(['PLY', 'TD']))].merge(s[['id', 'result', 'actual']], on='id', how='left'); p['player_id'] = p.pid.map(espn)
    return p.sort_values('ts').drop_duplicates(['gid', 'pid', 'stat'])
def main(a):
    R, T, X = pickle.load(open(a[0], 'rb')); oof = pd.read_pickle(a[1]); prod = E.load_prod(a[2].split(','), R['espn']); L = ledger(a[3], R['espn']); out = []
    for st, ls in (('rush_yds', 'rush.yds'), ('rec_yds', 'rec.yds'), ('rec', 'rec.rec'), ('pass_yds', 'pass.yds')):
        o, cols, W = E.build(X, oof, prod, st); past = o[o.t < 202613]; K = {c: Kernel(past[c].values, past.y.values, st == 'rec') for c in ('ens', 'lgbm', 'struct', 'xgb')}
        l = L[L.stat == ls].merge(o[['gid','player_id','ens','lgbm','struct','xgb','y','played','pos','sd_snap','gps','spread','total_line','season','week']], on=['gid','player_id'], how='inner')
        l = l[l.played == 1]; th = np.floor(l.line.values)[:, None] + 1
        for c in K: q = K[c].sf(l[c].values, th)[:, 0]; l['po_'+c] = q; l['ps_'+c] = np.where(l.kind == 'over', q, 1 - q)
        l['mean_v3'] = l.ens; l['po_prod'] = np.where(l.kind == 'over', l.p, 1 - l.p); l['po_mkt'] = np.where(l.kind == 'over', l.fairMarket, 1 - l.fairMarket); l['yo'] = (l.y > l.line).astype(int); l['win'] = np.where(l.kind == 'over', l.yo, 1 - l.yo); l['st'] = st; out.append(l)
    A = pd.concat(out, ignore_index=True); A['dec'] = dec(A.price.values); A.to_pickle(a[4]); return A
if __name__ == '__main__':
    A = main(sys.argv[1:]); L = lambda p, y: E.ll(p.values if hasattr(p, 'values') else p, y.values)
    print('rows', len(A), 'games', A.gid.nunique(), A.groupby('week').size().to_dict())
    for nm, d in [('ALL', A)] + list(A.groupby('st')):
        r = {k: ((d['po_'+k] - d.yo) ** 2).mean() for k in ('mkt', 'prod', 'ens', 'lgbm', 'struct', 'xgb')}; print(f'\n{nm} n={len(d)} over rate {d.yo.mean():.3f}  Brier', {k: round(v, 4) for k, v in r.items()}, 'logloss', {k: round(L(d['po_'+k], d.yo).mean(), 4) for k in ('mkt', 'prod', 'ens')})
        for a, b in (('prod', 'mkt'), ('ens', 'mkt'), ('ens', 'prod')): print(f'  {a}-{b} Brier diff', [round(x, 4) for x in E.cboot(((d['po_'+a] - d.yo) ** 2 - (d['po_'+b] - d.yo) ** 2).values, d.gid.values)])
        print('  mean abs gap to market: prod %.3f v3 %.3f | corr of gaps with result: prod %.3f v3 %.3f' % ((d.po_prod - d.po_mkt).abs().mean(), (d.po_ens - d.po_mkt).abs().mean(), np.corrcoef(d.po_prod - d.po_mkt, d.yo - d.po_mkt)[0, 1], np.corrcoef(d.po_ens - d.po_mkt, d.yo - d.po_mkt)[0, 1]), '| mean prod %.2f v3 %.2f actual %.2f line %.2f' % (d['mean'].astype(float).mean(), d.ens.mean(), d.y.mean(), d.line.mean()))
    print('\nblend weight on model (min log loss; week 15 -> scored on week 16)')
    for m in ('prod', 'ens'):
        f = lambda w, d: L(w * d['po_'+m] + (1 - w) * d.po_mkt, d.yo).mean(); g = np.arange(0, 1.01, .05); a, b = A[A.week <= 15], A[A.week >= 16]
        w = g[np.argmin([f(x, a) for x in g])]; print(m, 'fit wk<=15:', round(w, 2), '| wk16 logloss at w: %.4f, market only %.4f, 35%%: %.4f' % (f(w, b), f(0, b), f(.35, b)), '| best in hindsight on all', round(g[np.argmin([f(x, A) for x in g])], 2))
        def bw(seed): 
            r = np.random.default_rng(seed); gs = A.gid.unique(); pk = pd.DataFrame({'gid': r.choice(gs, len(gs))}); return g[np.argmin([f(x, d) for d in [pk.merge(A, on='gid')] for x in g])]
        print('   bootstrap 95% range of best weight', np.quantile([bw(i) for i in range(200)], [.025, .5, .975]))
    print('\nbiggest disagreements: hit rate vs predicted (production side)'); A['gap'] = A.p - A.fairMarket; print(A.groupby(pd.cut(A.gap, [-1, .02, .05, .1, .15, 1])).agg(n=('win', 'size'), model=('p', 'mean'), market=('fairMarket', 'mean'), hit=('win', 'mean')).round(3))
