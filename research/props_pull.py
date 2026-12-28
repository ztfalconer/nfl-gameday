"""Historical NFL prop prices (The Odds API, paid plan) for the V3 market test. DraftKings and FanDuel; rushing, receiving, receptions, passing.
Two prices per game: 20 hours before kickoff (when production usually bets) and 5 minutes before kickoff (close).
Modes: plan (no calls, prints the cost) | test (3 games) | full. Resumes from the saved file, never pays twice for a snapshot, and stops at the credit reserve.
Usage: python props_pull.py <mode> <games.csv> <props.jsonl>"""
import sys, os, json, time, urllib.request, urllib.parse, urllib.error, collections, datetime as dt, csv
from zoneinfo import ZoneInfo
B = os.environ.get('ODDS_BASE', 'https://api.the-odds-api.com/v4/historical/sports/americanfootball_nfl'); K = os.environ.get('ODDS_API_KEY', '').strip()
MK = 'player_rush_yds,player_reception_yds,player_receptions,player_pass_yds'; RESERVE = 3000; UTC = dt.timezone.utc
NAME = dict(ARI='Arizona Cardinals', ATL='Atlanta Falcons', BAL='Baltimore Ravens', BUF='Buffalo Bills', CAR='Carolina Panthers', CHI='Chicago Bears', CIN='Cincinnati Bengals', CLE='Cleveland Browns', DAL='Dallas Cowboys', DEN='Denver Broncos', DET='Detroit Lions', GB='Green Bay Packers', HOU='Houston Texans', IND='Indianapolis Colts', JAX='Jacksonville Jaguars', KC='Kansas City Chiefs', LA='Los Angeles Rams', LAC='Los Angeles Chargers', LV='Las Vegas Raiders', MIA='Miami Dolphins', MIN='Minnesota Vikings', NE='New England Patriots', NO='New Orleans Saints', NYG='New York Giants', NYJ='New York Jets', PHI='Philadelphia Eagles', PIT='Pittsburgh Steelers', SEA='Seattle Seahawks', SF='San Francisco 49ers', TB='Tampa Bay Buccaneers', TEN='Tennessee Titans', WAS='Washington Commanders')
iso = lambda t: t.astimezone(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')
class Stop(Exception): pass
left = None; spent = 0
def get(path, **q):
    global left, spent
    if left is not None and left < RESERVE: raise Stop(f'credit reserve reached ({left} left)')
    for i in range(5):
        try:
            with urllib.request.urlopen(f'{B}/{path}?' + urllib.parse.urlencode({**q, 'apiKey': K}), timeout=60) as h:
                r = h.headers.get('x-requests-remaining'); left = int(float(r)) if r else left; spent += int(float(h.headers.get('x-requests-last') or 0)); return json.load(h)
        except urllib.error.HTTPError as e:
            b = e.read(300).decode('utf8', 'replace').replace(K or '\0', '***')
            if e.code == 429: time.sleep(3 * (i + 1)); continue
            if e.code in (401, 403): raise Stop(f'HTTP {e.code}: {b}')
            if e.code in (404, 422): print('skip', path[:40], e.code, b[:120]); return None
            time.sleep(2 * (i + 1))
        except OSError as e: time.sleep(2 * (i + 1))
    return None
def games(f):
    now = dt.datetime.now(UTC); out = []
    for g in csv.DictReader(open(f)):
        if int(g['season']) < 2023 or g['game_type'] != 'REG' or int(g['week']) < 3 or g['home_score'] in ('', 'NA'): continue
        k = dt.datetime.strptime(g['gameday'] + ' ' + g['gametime'], '%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('America/New_York'))
        if k + dt.timedelta(hours=5) < now: out.append((g['game_id'], int(g['season']), int(g['week']), k, NAME[g['home_team']], NAME[g['away_team']]))
    return sorted(out, key=lambda x: x[3], reverse=True)   # newest first, so a partial pull is still the most useful part
def main(mode, gf, out):
    G = games(gf); have = set()
    if os.path.exists(out): have = {(r['game_id'], r['snap']) for r in map(json.loads, open(out))}
    todo = [(g, s) for g in G for s in ('bet', 'close') if (g[0], s) not in have]; c = collections.Counter(g[1] for g in G)
    print('games', len(G), dict(sorted(c.items())), '| snapshots saved', len(have), '| to pull', len(todo), '| most it can cost', len(todo) * 40 + len({g[3].date() for g, _ in todo}), 'credits')
    if mode == 'plan': return
    if not K: raise SystemExit('::error::ODDS_API_KEY is not set')
    if mode == 'test': todo = [x for x in todo if x[0][0] in {G[0][0], G[len(G) // 2][0], G[-1][0]}]
    ids, n, rows = {}, 0, 0
    try:
        with open(out, 'a') as f:
            for g, s in todo:
                gid, _, _, k, h, a = g; day = k.date()
                if day not in ids:
                    e = get('events', date=iso(k - dt.timedelta(hours=20)), commenceTimeFrom=iso(k.replace(hour=5, minute=0)), commenceTimeTo=iso(k.replace(hour=5, minute=0) + dt.timedelta(hours=24))); ids[day] = {(x['home_team'], x['away_team']): x['id'] for x in (e or {}).get('data') or []}
                i = ids[day].get((h, a))
                if not i: print('no event match', gid); continue
                r = get(f'events/{i}/odds', date=iso(k - (dt.timedelta(hours=20) if s == 'bet' else dt.timedelta(minutes=5))), markets=MK, bookmakers='draftkings,fanduel', oddsFormat='american')
                if r is None: continue
                P = [[b['key'], m['key'], o.get('description'), o['name'], o.get('point'), o['price'], m.get('last_update')] for b in (r.get('data') or {}).get('bookmakers', []) for m in b['markets'] for o in m['outcomes']]
                f.write(json.dumps(dict(game_id=gid, snap=s, ts=r.get('timestamp'), kickoff=iso(k), odds=P)) + '\n'); f.flush(); n += 1; rows += len(P)
                if n % 100 == 0: print(n, 'snapshots', rows, 'prices', left, 'credits left', flush=True)
                time.sleep(.25)
    except Stop as e: print('::warning::stopped:', e)
    print(f'pulled {n} snapshots, {rows} prices, {spent} credits used, {left} left'); 
    if mode == 'test' and n == 0: raise SystemExit(1)
if __name__ == '__main__': main(*sys.argv[1:])
