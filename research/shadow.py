"""Prospective shadow test. V3 forecasts exactly what production already forecast (same player, statistic, line, side, price),
before kickoff, into an append-only file. Nothing here writes to production branches or to the app.
  python shadow.py pending <ledger> <v3dir>                      -> prints the number of unshadowed forecasts
  python shadow.py predict <nflverse> <games.csv> <ledger> <v3dir>
  python shadow.py grade   <nflverse> <games.csv> <ledger> <v3dir>
  python shadow.py report  <ledger> <v3dir>"""
import sys, os, json, glob, datetime as dt, numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); SM = {'rush.yds': 'rush_yds', 'rec.yds': 'rec_yds', 'rec.rec': 'rec', 'pass.yds': 'pass_yds', 'td': 'td'}
TO_NV = {'LAR': 'LA', 'WSH': 'WAS'}
now = lambda: dt.datetime.now(dt.timezone.utc)
def jl(f): return [json.loads(x) for x in open(f) if x.strip()] if os.path.exists(f) else []
def preds(led): return [p for f in sorted(glob.glob(f'{led}/predictions-*.jsonl')) for p in jl(f)]
def odds(led): return [p for f in sorted(glob.glob(f'{led}/odds/odds-*.jsonl')) for p in jl(f)]
ko = lambda s: pd.Timestamp(s).tz_convert('UTC') if pd.Timestamp(s).tzinfo else pd.Timestamp(s, tz='UTC')
def pending(led, out):
    have = {x['id'] for f in glob.glob(f'{out}/forecasts-*.jsonl') for x in jl(f)}; t = pd.Timestamp(now())
    return [p for p in preds(led) if p['model'] == 'v2' and p['stat'] in SM and p.get('pid') and p['id'] not in have and ko(p['kickoff']) > t]
class Frozen:
    def __init__(s, d, st):
        from dist import Kernel
        s.w = d['stats'][st]['weights']; s.td = st == 'td'; s.d = d['stats'][st]
        if not s.td: s.K = object.__new__(Kernel); s.K.count = st == 'rec'; s.K.g = np.array(s.d['g']); s.K.k = np.array(s.d['k']); s.K.S = np.array(s.d['S'])
    def mean(s, o): m = o[list(s.w)]; m = m.apply(lambda c: c.fillna(m.mean(axis=1))); return (m * pd.Series(s.w)).sum(axis=1)
    def p_td(s, m): p = 1 - np.exp(-np.maximum(m, .002)); z = s.d['a'] + s.d['b'] * np.log(p / (1 - p)); return 1 / (1 + np.exp(-z))
def prob(F, st, m, kind, line):
    """chance the pick wins (pushes on whole-number lines excluded from both sides, as production does)"""
    if st == 'td': return float(F.p_td(m))
    q = lambda t: float(F.K.sf(np.array([m]), np.array([[float(t)]]))[0, 0]) if t > 0 else 1.
    if kind == 'atLeast': return q(line)
    up = q(np.floor(line) + 1); return up if kind == 'over' else 1 - q(np.ceil(line))
def future_context(R, led, pend):
    """fill schedule rows of upcoming games with the last sportsbook line recorded before now and last week's starters"""
    G = R['G']; t = pd.Timestamp(now()); last = {}
    for r in odds(led):
        if r['mkt'] in ('spread', 'total') and r['sel'] in ('home', 'over') and r.get('point') is not None and ko(r['ts']) <= t and 'draft' in r['book'].lower(): last[(r['gid'], r['mkt'])] = r['point']
    for g in {p['gid'] for p in pend}:
        i = G.index[G.gid == g]
        if (g, 'spread') in last: G.loc[i, 'spread_line'] = -last[(g, 'spread')]
        if (g, 'total') in last: G.loc[i, 'total_line'] = last[(g, 'total')]
        for s in ('home', 'away'):
            tm = G.loc[i, s+'_team'].iloc[0]; x = G[(G.score_known) & ((G.home_team == tm) | (G.away_team == tm))].sort_values('gameday').tail(1)
            if G.loc[i, s+'_qb_id'].isna().any() and len(x): G.loc[i, s+'_qb_id'] = x.home_qb_id.iloc[0] if x.home_team.iloc[0] == tm else x.away_qb_id.iloc[0]
    return last
def predict(nv, games, led, out):
    import features as F, models as M
    P = pending(led, out)
    if not P: print('nothing to shadow'); return
    fz = json.load(open(f'{HERE}/frozen_v3.json')); season = max(p['season'] for p in P); R = F.load(nv, games, range(2019, season + 1)); R['G']['score_known'] = R['G'].home_score.notna(); last = future_context(R, led, P); T = F.team_table(R)
    g = R['G'].set_index('gid')[['game_id', 'season', 'week']]; ex = pd.DataFrame([dict(game_id=g.game_id.get(p['gid']), team=TO_NV.get(p['team'], p['team']), player_id=R['espn'].get(p['pid'])) for p in P]); X = F.player_table(R, T, ex.dropna()); X['t'] = X.season * 100 + X.week
    tgt = X[X.game_id.isin(set(ex.game_id)) & (X.played == 0)]; tr0 = X[(X.played == 1) & (X.gp > 0) & X.game_id.isin(set(R['G'][R['G'].score_known].game_id)) & ~X.game_id.isin(set(ex.game_id))]; vol = M.team_volume(tr0, tgt); M_ = {}
    for st in M.Y:
        te = tgt[tgt.pos == 'QB'] if st == 'pass_yds' else tgt[tgt.pos != 'QB'] if st in ('rec', 'rec_yds') else tgt; o = M.all_means(M.pool(tr0, st), te, st, vol.loc[te.index]) if len(te) else None; Z = Frozen(fz, st)
        if o is not None: M_[st] = (Z, dict(zip(zip(te.game_id, te.player_id), Z.mean(o))))
    new = []; ts = now(); skipped = 0; w = fz['market_adjust_weight']
    for p, e in zip(P, ex.itertuples()):
        st = SM[p['stat']]; Z, d = M_.get(st, (None, {})); m = d.get((e.game_id, e.player_id))
        if m is None or not np.isfinite(m) or pd.Timestamp(now()) >= ko(p['kickoff']): skipped += 1; continue
        pv = prob(Z, st, max(m, .02), p['kind'], p['line']); r = dict(id=p['id'], version=fz['version'], ts=now().isoformat(), prod_ts=p['ts'], kickoff=p['kickoff'], season=int(g.season[p['gid']]), week=int(g.week[p['gid']]), gid=p['gid'], pid=p['pid'], gsis=e.player_id, game_id=e.game_id, player=p['player'], team=p['team'], market=p['market'], stat=p['stat'], kind=p['kind'], line=p['line'], price=p['price'], book=p.get('book'), label=p['label'],
            fair=p['fairMarket'], p_prod=p['p'], p_v3=round(pv, 5), p_v3_adj=round(w * pv + (1 - w) * p['fairMarket'], 5) if p['fairMarket'] is not None else None, mean_prod=p['mean'], mean_v3=round(float(m), 3), spread_used=last.get((p['gid'], 'spread')), total_used=last.get((p['gid'], 'total')))
        if st != 'td': gr = np.concatenate([np.arange(0, 60, 1), np.arange(60, 260, 5), np.arange(260, 520, 10)]) if st != 'rec' else np.arange(0, 16); s = np.r_[1., Z.K.sf(np.full(len(gr) - 1, max(m, .02)), gr[1:, None].astype(float))[:, 0]]; r['q'] = [int(gr[np.searchsorted(-s, -(1 - q), 'right') - 1]) for q in (.1, .25, .5, .75, .9)]
        new.append(r)
    os.makedirs(out, exist_ok=True)
    with open(f'{out}/forecasts-{season}.jsonl', 'a') as f: f.writelines(json.dumps(r) + '\n' for r in new)
    print(f'{len(new)} forecasts recorded, {skipped} skipped, {len(set(r["gid"] for r in new))} games')
def grade(nv, games, led, out):
    """grades both models on the same corrected rule: took a snap with no box-score line = zero, no snap = void"""
    f = [x for q in sorted(glob.glob(f'{out}/forecasts-*.jsonl')) for x in jl(q)]; done = {x['id']: x for x in jl(f'{out}/grades.jsonl')}; f = [x for x in f if pd.Timestamp(now()) > ko(x['kickoff']) + pd.Timedelta(hours=5)]
    if not f: print('nothing to grade'); return
    P = pd.read_parquet(f'{nv}/players.parquet'); pfr = P.dropna(subset=['pfr_id', 'gsis_id']).drop_duplicates('pfr_id').set_index('pfr_id').gsis_id; new = []
    G = pd.read_csv(games, low_memory=False).set_index('game_id')
    for y in {x['season'] for x in f}:
        s = pd.read_parquet(f'{nv}/stats_player_week_{y}.parquet').set_index(['game_id', 'player_id']); sn = pd.read_parquet(f'{nv}/snap_counts_{y}.parquet'); sn['g'] = sn.pfr_player_id.map(pfr); snap = {(a, b): c for a, b, c in zip(sn.game_id, sn.g, sn.offense_snaps)}; games_ok = set(sn.game_id) & set(s.index.get_level_values(0)); idx = set(s.index)
        for x in f:
            k = (x['game_id'], x['gsis'])
            if x['season'] != y or x['game_id'] not in games_ok or pd.isna(G.home_score.get(x['game_id'])): continue
            if k in idx: r = s.loc[k]; r = r.iloc[0] if isinstance(r, pd.DataFrame) else r; a = {'rush.yds': r.rushing_yards, 'rec.yds': r.receiving_yards, 'rec.rec': r.receptions, 'pass.yds': r.passing_yards, 'td': r.rushing_tds + r.receiving_tds + r.special_teams_tds}[x['stat']]; a = 0. if pd.isna(a) else float(a); touched = (r.attempts or 0) + (r.carries or 0) + (r.targets or 0) > 0
            else: a, touched = 0., False
            if not touched and not snap.get(k, 0) > 0: res = 'void'; a = None
            else: L = x['line']; res = ('win' if a >= L else 'loss') if x['kind'] == 'atLeast' else 'push' if a == L else 'win' if (a > L) == (x['kind'] == 'over') else 'loss'
            q = done.get(x['id'])
            if q and q['result'] == res and q['actual'] == a: continue
            new.append(dict(id=x['id'], at=now().isoformat(), actual=a, result=res, correction=bool(q)))
    with open(f'{out}/grades.jsonl', 'a') as h: h.writelines(json.dumps(r) + '\n' for r in new)
    print(len(new), 'graded')
NAME = {'rush.yds': 'Rushing yards', 'rec.yds': 'Receiving yards', 'rec.rec': 'Receptions', 'pass.yds': 'Passing yards', 'td': 'Anytime TD'}
def report(led, out):
    import evaluate as E
    f = pd.DataFrame([x for q in sorted(glob.glob(f'{out}/forecasts-*.jsonl')) for x in jl(q)]); g = pd.DataFrame(jl(f'{out}/grades.jsonl')); wk = now().strftime('%Y-%m-%d'); L = [f'# V3 shadow report, {wk}', '']
    if len(g): f = f.merge(g.drop_duplicates('id', keep='last')[['id', 'result', 'actual']], on='id', how='left')
    n0 = len(f); d = f[f.result.isin(['win', 'loss'])].copy() if len(g) and len(f) else f.iloc[0:0].copy(); L += [f'{n0} forecasts recorded before kickoff, {len(d)} graded, {d.gid.nunique() if len(d) else 0} games.', 'Lower Brier score is better. A difference counts only when its range excludes zero, and no promotion is considered before the sample in PROTOCOL.md.', '']
    if len(d):
        d['y'] = (d.result == 'win').astype(float); d['lag_h'] = (pd.to_datetime(d.ts, format='ISO8601', utc=True) - pd.to_datetime(d.prod_ts, format='ISO8601', utc=True)).dt.total_seconds() / 3600; L += [f'Median delay between the production forecast and its V3 copy: {d.lag_h.median():.1f} hours.', '', '## Accuracy, all forecasts', '| Category | Graded | Games | Production Brier | V3 Brier | V3 minus production (95% range) | Production calibration error | V3 calibration error | Production miss | V3 miss | V3 80% range holds |', '|---|---|---|---|---|---|---|---|---|---|---|']
        for n, x in [('All', d)] + [(NAME[k], v) for k, v in d.groupby('stat')]:
            y = x.y.values; b = E.cboot((x.p_v3 - y) ** 2 - (x.p_prod - y) ** 2, x.gid.values); num = x[x.mean_prod.notna() & x.actual.notna() & (x.stat != 'td')]; u = num.drop_duplicates(['gid', 'pid', 'stat']); c = u[u.q.notna()] if 'q' in u else u.iloc[:0]; one = n != 'All' and len(u)
            L.append(f'| {n} | {len(x)} | {x.gid.nunique()} | {((x.p_prod-y)**2).mean():.4f} | {((x.p_v3-y)**2).mean():.4f} | {b[0]:+.4f} ({b[1]:+.4f} to {b[2]:+.4f}) | {E.ece(x.p_prod.values, y):.3f} | {E.ece(x.p_v3.values, y):.3f} | ' + (f'{(u.mean_prod-u.actual).abs().mean():.1f} | {(u.mean_v3-u.actual).abs().mean():.1f} | {100*np.mean([a <= v <= b_ for (a, _, _, _, b_), v in zip(c.q, c.actual)]):.0f}% |' if one else '| | |'))
        m = d[d.fair.notna()]
        if len(m):
            L += ['', '## Against the sportsbook (two-sided prices, margin removed)', '| Category | Graded | Market Brier | Production | V3 | V3 at 15% weight | V3 minus market (95% range) |', '|---|---|---|---|---|---|---|']
            for n, x in [('All', m)] + [(NAME[k], v) for k, v in m.groupby('stat')]: y = x.y.values; b = E.cboot((x.p_v3 - y) ** 2 - (x.fair - y) ** 2, x.gid.values); B = lambda c: f'{((x[c]-y)**2).mean():.4f}'; L.append(f'| {n} | {len(x)} | {B("fair")} | {B("p_prod")} | {B("p_v3")} | {B("p_v3_adj")} | {b[0]:+.4f} ({b[1]:+.4f} to {b[2]:+.4f}) |')
            dec = np.where(m.price > 0, 1 + m.price / 100, 1 + 100 / m.price.abs()); L += ['', '## Simulated flat bets at the recorded price (context only)', '| Rule | Bets | Games | ROI (95% range) |', '|---|---|---|---|']
            for n, p in (('Production 35% weight, positive EV', .35 * m.p_prod + .65 * m.fair), ('V3 15% weight, positive EV', m.p_v3_adj), ('V3 alone, positive EV', m.p_v3)):
                k = (p * dec - 1 > 0).values; r = np.where(m.y == 1, dec - 1, -1)[k]
                if k.sum() >= 2: b = E.cboot(r, m.gid.values[k]); L.append(f'| {n} | {k.sum()} | {b[3]} | {100*b[0]:+.1f}% ({100*b[1]:+.1f}% to {100*b[2]:+.1f}%) |')
            L += ['', 'The side of each bet is the one production chose, so V3 is judged on the same bets, not on its own picks.']
    os.makedirs(f'{out}/reports', exist_ok=True); t = '\n'.join(L) + '\n'; (now().weekday() == 1 or '--archive' in sys.argv) and open(f'{out}/reports/{wk}.md', 'w').write(t); open(f'{out}/LATEST.md', 'w').write(t); print(t)
if __name__ == '__main__':
    sys.path.insert(0, HERE); c, a = sys.argv[1], sys.argv[2:]
    if c == 'pending': print(len(pending(*a)))
    else: {'predict': predict, 'grade': grade, 'report': report}[c](*a)
