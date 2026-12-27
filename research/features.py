"""V3 research features. Every feature of a game uses only games played earlier plus information published before kickoff
(schedule, betting lines, final injury report, weekly roster status). Outcomes of the game itself are only in y_* columns.
Source: nflverse (free, CC-BY 4.0): play-by-play, weekly stats, snap counts, injuries, rosters, schedules."""
import numpy as np, pandas as pd, os
SK = ['QB', 'RB', 'WR', 'TE']
TEAM = {'LA': 'LAR', 'WAS': 'WSH'}            # nflverse -> ESPN abbreviations used by the ledger

def _pbp(D, y):
    c = ['game_id','season','week','season_type','posteam','defteam','play_type','yards_gained','epa','pass_attempt','rush_attempt','sack','qb_dropback','qb_kneel','qb_spike','yardline_100',
         'receiver_player_id','rusher_player_id','complete_pass','air_yards','touchdown','wp','qtr','pass_oe','two_point_attempt','game_seconds_remaining','fixed_drive','rushing_yards','receiving_yards']
    p = pd.read_parquet(f'{D}/play_by_play_{y}.parquet', columns=c)
    return p[p.posteam.notna() & (p.two_point_attempt != 1)]

def load(D, games_csv, years):
    P = pd.read_parquet(f'{D}/players.parquet')
    pfr = P.dropna(subset=['pfr_id', 'gsis_id']).drop_duplicates('pfr_id').set_index('pfr_id').gsis_id
    espn = P.dropna(subset=['espn_id', 'gsis_id']).copy(); espn['espn_id'] = espn.espn_id.astype(float).astype(int).astype(str)
    espn = espn.drop_duplicates('espn_id').set_index('espn_id').gsis_id.to_dict()
    G = pd.read_csv(games_csv, low_memory=False); G = G[G.season.isin(years)].copy()
    G['gid'] = G.espn.map(lambda x: str(int(x)) if x == x else None)
    st, sn, inj, ro, team, rz = [], [], [], [], [], []
    for y in years:
        s = pd.read_parquet(f'{D}/stats_player_week_{y}.parquet', columns=['player_id','player_display_name','position','season','week','game_id','team','opponent_team','attempts','completions','passing_yards','passing_epa','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','receiving_air_yards'])
        st.append(s)
        x = pd.read_parquet(f'{D}/snap_counts_{y}.parquet'); x['player_id'] = x.pfr_player_id.map(pfr); sn.append(x[x.offense_snaps > 0][['game_id','season','week','team','player_id','player','position','offense_snaps','offense_pct']])
        i = pd.read_parquet(f'{D}/injuries_{y}.parquet'); inj.append(i[['season','week','team','gsis_id','report_status','practice_status']])
        r = pd.read_parquet(f'{D}/roster_weekly_{y}.parquet'); r['eid'] = r.espn_id.map(lambda v: str(int(float(v))) if pd.notna(v) and str(v).strip() else None)
        espn.update({k: v for k, v in zip(r.eid, r.gsis_id) if k and pd.notna(v) and k not in espn})
        ro.append(r[['season','week','team','gsis_id','position','status','full_name']])
        p = _pbp(D, y)
        run = p[(p.pass_attempt == 1) | (p.rush_attempt == 1)]
        t = run.groupby(['game_id','season','week','posteam','defteam']).agg(plays=('epa','size'), epa=('epa','mean'), succ=('epa', lambda v: (v > 0).mean())).reset_index()
        pa = run[(run.pass_attempt == 1) & (run.sack != 1)].groupby(['game_id','posteam']).agg(att=('epa','size'), pyds=('yards_gained','sum'), cmp=('complete_pass','sum'), pepa=('epa','mean')).reset_index()
        ra = run[run.rush_attempt == 1].groupby(['game_id','posteam']).agg(ratt=('epa','size'), ryds=('yards_gained','sum'), repa=('epa','mean'), rexp=('yards_gained', lambda v: (v >= 15).mean())).reset_index()
        oe = p.groupby(['game_id','posteam']).agg(proe=('pass_oe','mean'), drives=('fixed_drive','nunique')).reset_index()
        neutral = p[(p.wp.between(.2, .8)) & (p.qtr <= 3)]
        nt = neutral.sort_values(['game_id','game_seconds_remaining'], ascending=[True, False]).copy()
        nt['gap'] = nt.groupby(['game_id','posteam','fixed_drive']).game_seconds_remaining.diff(-1); pace = nt[nt.gap.between(1, 60)].groupby(['game_id','posteam']).gap.mean().rename('pace').reset_index()
        for q in (pa, ra, oe, pace): t = t.merge(q, on=['game_id','posteam'], how='left')
        team.append(t)
        z = run[run.yardline_100 <= 20]
        a = z[z.receiver_player_id.notna()].groupby(['game_id','receiver_player_id']).size().rename('rz_t'); b = z[z.rusher_player_id.notna() & (z.yardline_100 <= 10)].groupby(['game_id','rusher_player_id']).size().rename('rz_c')
        a.index.names = b.index.names = ['game_id','player_id']; rz.append(pd.concat([a, b], axis=1).reset_index())
    return dict(G=G, st=pd.concat(st), sn=pd.concat(sn), inj=pd.concat(inj), ro=pd.concat(ro), team=pd.concat(team), rz=pd.concat(rz), espn=espn)

def _ew(df, by, col, hl, min_periods=1):
    """exponentially weighted mean of strictly earlier rows"""
    g = df.groupby(by, sort=False)[col]
    return g.transform(lambda s: s.ewm(halflife=hl, min_periods=min_periods, ignore_na=True).mean().shift(1))

def team_table(R):
    G = R['G']; rows = []
    for side, o, sg in (('home', 'away', 1), ('away', 'home', -1)):
        x = G[['game_id','gid','season','week','game_type','gameday','gametime','total_line','roof','temp','wind','location','surface', side+'_team', o+'_team', side+'_score', o+'_score', side+'_rest', o+'_rest', side+'_qb_id', o+'_qb_id', 'spread_line']].copy()
        x.columns = ['game_id','gid','season','week','game_type','gameday','gametime','total_line','roof','temp','wind','location','surface','team','opp','pf','pa','rest','opp_rest','qb','opp_qb','sp']
        x['spread'] = x.sp * sg; x['home'] = np.where(x.location == 'Neutral', 0, sg); rows.append(x)
    T = pd.concat(rows).drop(columns=['sp', 'location'])
    T['imp'] = (T.total_line + T.spread) / 2
    T = T.merge(R['team'].rename(columns={'posteam':'team'}).drop(columns=['defteam','season','week']), on=['game_id','team'], how='left')
    T = T.sort_values(['gameday','gametime','game_id']).reset_index(drop=True)
    T['prate'] = T.att / (T.att + T.ratt); T['ypa'] = T.pyds / T.att; T['ypc'] = T.ryds / T.ratt; T['cr'] = T.cmp / T.att
    base = ['plays','att','ratt','prate','ypa','ypc','cr','epa','pepa','repa','pace','proe','drives','pf','rexp']
    for c in base: T['o_'+c] = _ew(T, 'team', c, 6)
    lg = T.groupby(['season','week'])[base].mean().reset_index()
    # defence: what it allowed relative to what that offence normally does (opponent-adjusted), earlier games only
    D = T[['game_id','team','opp','gameday','gametime']+base+['o_'+c for c in base]].copy()
    for c in base: D['adj_'+c] = D[c] - D['o_'+c]
    D = D.sort_values(['gameday','gametime','game_id'])
    for c in base: D['d_'+c] = _ew(D, 'opp', 'adj_'+c, 8)
    T = T.merge(D[['game_id','team']+['d_'+c for c in base]], on=['game_id','team'])
    T['dome'] = T.roof.isin(['dome', 'closed']).astype(int); T['wind_'] = np.where(T.dome == 1, 0, T.wind); T['temp_'] = np.where(T.dome == 1, 70, T.temp)
    # quarterback expected to start: efficiency over his own earlier games
    q = R['st'][R['st'].attempts > 0][['game_id','player_id','attempts','passing_epa','passing_yards']].merge(T[['game_id','gameday','gametime']].drop_duplicates('game_id'), on='game_id').sort_values(['gameday','gametime'])
    q['e'] = q.passing_epa / q.attempts
    hist = {k: (v[['gameday']].astype(str).values[:, 0], v.e.values, v.attempts.values) for k, v in q.groupby('player_id')}
    def qbv(pid, day):
        h = hist.get(pid)
        if h is None: return -.08, 0
        m = h[0] < str(day); e, a = h[1][m][-24:], h[2][m][-24:]
        w = a * .5 ** (np.arange(len(e))[::-1] / 10) if len(e) else np.array([])
        return ((e * w).sum() + 100 * -.03) / (w.sum() + 100), a.sum()
    v = [qbv(p, d) for p, d in zip(T.qb, T.gameday)]; T['qb_epa'] = [a for a, _ in v]; T['qb_att'] = [b for _, b in v]
    T['qb_change'] = (T.qb != T.groupby('team').qb.shift(1)).astype(int)
    return T

def player_table(R, T, extra=None):
    """one row per player-game with offensive snaps (plus `extra` upcoming rows: game_id, team, player_id)"""
    sn, st = R['sn'], R['st']
    pos = R['ro'].dropna(subset=['gsis_id']).drop_duplicates('gsis_id', keep='last').set_index('gsis_id').position
    A = st[['game_id','team','player_id','attempts','completions','passing_yards','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','receiving_air_yards']]
    A = A[(A.attempts > 0) | (A.carries > 0) | (A.targets > 0)]
    X = sn[sn.player_id.notna()][['game_id','team','player_id','offense_snaps','offense_pct']].merge(A, on=['game_id','team','player_id'], how='outer')
    X['played'] = 1
    if extra is not None and len(extra):
        e = extra[['game_id','team','player_id']].drop_duplicates().merge(X[['game_id','player_id']], on=['game_id','player_id'], how='left', indicator=True); X = pd.concat([X, e[e._merge == 'left_only'].drop(columns='_merge').assign(played=0)])
    X['pos'] = X.player_id.map(pos).replace({'FB': 'RB', 'HB': 'RB'}); X = X[X.pos.isin(SK)]
    X = X.merge(R['rz'], on=['game_id','player_id'], how='left')
    X = X.merge(T, on=['game_id','team'], how='inner').sort_values(['gameday','gametime','game_id']).reset_index(drop=True)
    num = ['attempts','completions','passing_yards','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','receiving_air_yards','rz_t','rz_c']
    pl = X.played == 1
    for c in num: X[c] = np.where(pl, X[c].fillna(0), np.nan)
    X['y_rush_yds'], X['y_rec_yds'], X['y_rec'], X['y_pass_yds'], X['y_td'] = X.rushing_yards, X.receiving_yards, X.receptions, X.passing_yards, X.rushing_tds + X.receiving_tds
    X['y_car'], X['y_tgt'], X['y_att'] = X.carries, X.targets, X.attempts
    X['ts'] = X.targets / X.att; X['cs'] = X.carries / X.ratt; X['snap'] = X.offense_pct; X['ays'] = X.receiving_air_yards / X.groupby(['game_id','team']).receiving_air_yards.transform('sum').clip(lower=1)
    X['as_'] = X.attempts / X.att
    k = 'player_id'
    for c in ['ts','cs','snap','ays','as_','targets','carries','receptions','receiving_yards','rushing_yards','passing_yards','attempts','rz_t','rz_c','y_td']:
        X['s_'+c] = _ew(X, k, c, 2); X['l_'+c] = _ew(X, k, c, 8)
    for c in ['receiving_yards','rushing_yards','receptions','passing_yards','targets','carries','ts','cs','y_td','attempts']:
        X['m17_'+c] = X.groupby(k, sort=False)[c].transform(lambda s: s.rolling(17, min_periods=1).mean().shift(1))
        X['ew5_'+c] = _ew(X, k, c, 4)
    for c in ['targets','carries','snap']:
        X['last_'+c] = X.groupby(k)[c].shift(1); X['sd_'+c] = X.groupby(k)[c].transform(lambda s: s.rolling(8, min_periods=3).std().shift(1))
    # decayed sums for efficiency, shrunk to position averages
    for a in ['targets','receptions','receiving_yards','carries','rushing_yards','attempts','completions','passing_yards','receiving_tds','rushing_tds','receiving_air_yards']:
        X['S_'+a] = X.groupby(k, sort=False)[a].transform(lambda s: s.ewm(halflife=14, ignore_na=True).mean().shift(1)) * X.groupby(k)[a].transform(lambda s: (1 - .5 ** (s.notna().cumsum().shift(1) / 14)) / (1 - .5 ** (1 / 14)))
    lg = X[X.season <= X.season.min() + 1].groupby('pos')[num].sum(); lg = lg.assign(cr=lg.receptions/lg.targets, ypt=lg.receiving_yards/lg.targets, ypc=lg.rushing_yards/lg.carries, tdt=lg.receiving_tds/lg.targets, tdc=lg.rushing_tds/lg.carries, adot=lg.receiving_air_yards/lg.targets, ypatt=lg.passing_yards/lg.attempts.clip(lower=1))
    sh = lambda n, d, r, K: (X['S_'+n].fillna(0) + K * X.pos.map(lg[r])) / (X['S_'+d].fillna(0) + K)
    X['e_cr'], X['e_ypt'], X['e_ypc'], X['e_tdt'], X['e_tdc'], X['e_adot'], X['e_ypatt'] = sh('receptions','targets','cr',40), sh('receiving_yards','targets','ypt',60), sh('rushing_yards','carries','ypc',90), sh('receiving_tds','targets','tdt',80), sh('rushing_tds','carries','tdc',90), sh('receiving_air_yards','targets','adot',20), sh('passing_yards','attempts','ypatt',200)
    X['gp'] = X.groupby(k).cumcount(); X['gps'] = X.groupby([k, 'season']).cumcount(); X['new_team'] = ((X.groupby(k).team.shift(1) != X.team) & (X.gp > 0)).astype(int)
    X['gap'] = (pd.to_datetime(X.gameday) - pd.to_datetime(X.groupby(k).gameday.shift(1))).dt.days.clip(upper=300)
    # position-group defence: yards allowed per attempt to this position, earlier games only
    pg = X[X.played == 1].groupby(['game_id','opp','pos','gameday','gametime'])[['receiving_yards','targets','receptions']].sum().reset_index().merge(T[['game_id','opp','att']], on=['game_id','opp']).sort_values(['gameday','gametime'])
    pg['pya'] = pg.receiving_yards / pg.att; pg['pts_'] = pg.targets / pg.att
    fut = T[['game_id','opp','gameday','gametime']].merge(pd.DataFrame({'pos': SK}), how='cross').merge(pg[['game_id','opp','pos','pya','pts_']], on=['game_id','opp','pos'], how='left').sort_values(['gameday','gametime'])
    fut['dp_ypa'] = _ew(fut, ['opp','pos'], 'pya', 8); fut['dp_ts'] = _ew(fut, ['opp','pos'], 'pts_', 8)
    X = X.merge(fut[['game_id','opp','pos','dp_ypa','dp_ts']], on=['game_id','opp','pos'], how='left')
    X = _absences(X, R, T)
    for i, p in enumerate(SK): X['pos_'+p] = (X.pos == p).astype(int)
    return X

def _absences(X, R, T):
    """target/carry share vacated by regulars who are listed Out/Doubtful or are on reserve this week; O-line starters out"""
    inj = R['inj'].dropna(subset=['gsis_id']); out = set(zip(*[inj[inj.report_status.isin(['Out','Doubtful'])][c] for c in ('season','week','gsis_id')]))
    res = R['ro'][R['ro'].status.isin(['RES','CUT','EXE','RET','TRC','TRD','NWT'])]; out |= set(zip(res.season, res.week, res.gsis_id))
    q = inj[inj.report_status == 'Questionable']; qs = set(zip(q.season, q.week, q.gsis_id)); dn = inj[inj.practice_status.fillna('').str.contains('Did Not|Limited')]; ds = set(zip(dn.season, dn.week, dn.gsis_id))
    key = list(zip(X.season, X.week, X.player_id)); X['quest'] = [int(k in qs) for k in key]; X['limited'] = [int(k in ds) for k in key]
    pl = X[X.played == 1][['game_id','team','player_id','pos','ts','cs','gameday']]
    by = {k: v for k, v in pl.groupby(['team','game_id'])}
    order = T.sort_values(['gameday','gametime']).groupby('team').game_id.apply(list).to_dict()
    ol = R['sn'].copy(); s2 = ol[ol.position.isin(['T','G','C','OL','OT','OG'])]; olby = {k: set(v[v.offense_pct >= .5].player_id.dropna()) for k, v in s2.groupby(['team','game_id'])}
    meta = T.set_index(['game_id','team'])[['season','week']]; rows = []
    played = {k: set(v.player_id) for k, v in pl.groupby(['game_id','team'])}
    for t, gs in order.items():
        for i, g in enumerate(gs):
            prev = [by[(t, h)] for h in gs[max(0, i-4):i] if (t, h) in by]
            if not prev: continue
            s, w = meta.loc[(g, t)]; h = pd.concat(prev); a = h.groupby(['player_id','pos'])[['ts','cs']].mean().reset_index()
            m = a[[(s, w, p) in out for p in a.player_id]]
            lo = [olby.get((t, h), set()) for h in gs[max(0, i-3):i]]; reg = [p for p in set().union(*lo) if sum(p in x for x in lo) >= 2] if lo else []
            r = dict(game_id=g, team=t, vac_ts=m.ts.sum(), vac_cs=m.cs.sum(), ol_out=sum((s, w, p) in out for p in reg))
            for p in ('RB','WR','TE'): r['vts_'+p] = m[m.pos == p].ts.sum(); 
            r['vcs_RB'] = m[m.pos == 'RB'].cs.sum(); rows.append(r)
    X = X.merge(pd.DataFrame(rows), on=['game_id','team'], how='left')
    X['vac_same'] = np.select([X.pos == p for p in ('RB','WR','TE')], [X['vts_'+p] for p in ('RB','WR','TE')], 0.)
    return X

ENV = ['home','rest','opp_rest','dome','wind_','temp_']; MKT = ['spread','total_line','imp']; INJ = ['vac_ts','vac_cs','vac_same','vcs_RB','ol_out','quest','limited','qb_change']
TEAMF = ['o_'+c for c in ['plays','att','ratt','prate','ypa','ypc','cr','pepa','repa','pace','proe','pf']]; DEFF = ['d_'+c for c in ['plays','att','ratt','ypa','ypc','cr','pepa','repa','pace','pf']] + ['dp_ypa','dp_ts']; QBF = ['qb_epa','qb_att']
USE = [a+c for c in ['ts','cs','snap','ays'] for a in ('s_','l_')] + ['last_targets','last_carries','last_snap','sd_targets','sd_carries','sd_snap','gp','gps','new_team','gap','pos_QB','pos_RB','pos_WR','pos_TE']
RECF = ['s_targets','l_targets','s_receptions','l_receptions','s_receiving_yards','l_receiving_yards','m17_receiving_yards','m17_receptions','e_cr','e_ypt','e_adot']
RUSHF = ['s_carries','l_carries','s_rushing_yards','l_rushing_yards','m17_rushing_yards','e_ypc']
PASSF = ['s_attempts','l_attempts','s_passing_yards','l_passing_yards','m17_passing_yards','e_ypatt','s_as_','l_as_']; TDF = ['s_rz_t','l_rz_t','s_rz_c','l_rz_c','l_y_td','m17_y_td','e_tdt','e_tdc','l_targets','l_carries']
FEATS = {'rec_yds': USE+RECF+TEAMF+DEFF+QBF+ENV+MKT+INJ, 'rec': USE+RECF+TEAMF+DEFF+QBF+ENV+MKT+INJ, 'rush_yds': USE+RUSHF+TEAMF+DEFF+QBF+ENV+MKT+INJ,
         'pass_yds': PASSF+['last_snap','gp','gps','new_team','gap']+TEAMF+DEFF+QBF+ENV+MKT+INJ, 'td': USE+TDF+TEAMF+DEFF+QBF+ENV+MKT+INJ}
GROUPS = {'recent usage': [c for c in USE if c.startswith(('s_','last_'))]+['s_targets','s_receptions','s_receiving_yards','s_carries','s_rushing_yards','s_attempts','s_passing_yards','s_as_'], 'sportsbook spread/total': MKT, 'injuries & absences': INJ, 'opponent defence': DEFF, 'team offence & pace': TEAMF, 'quarterback': QBF, 'weather, rest, venue': ENV,
          'player efficiency': ['e_cr','e_ypt','e_adot','e_ypc','e_ypatt'], 'red-zone role': ['s_rz_t','l_rz_t','s_rz_c','l_rz_c']}
