"""Free 2026 prop-price history (OddsPapi) for the V3 market test. For each finished game keeps, per player, statistic and book, the balanced
over/under line at two moments: 20 hours before kickoff (when production usually bets) and 15 minutes before kickoff (close; every line shows as suspended at 5 minutes).
History calls do not use the monthly quota; fixture and market lists do (about 20 of 250). Usage: python oddspapi_pull.py <games.csv> <out.jsonl> [max games]"""
import sys, os, json, time, csv, threading, datetime as dt, urllib.request, urllib.parse, urllib.error
from zoneinfo import ZoneInfo
from props_pull import NAME
K = os.environ.get('ODDSPAPI_KEY', '').strip(); UTC = dt.timezone.utc; last = [0.]; LK = threading.Lock()
STAT = {'Rush Yards': 'rush_yds', 'Receiving Yards': 'rec_yds', 'Receptions': 'rec', 'Pass Yards': 'pass_yds'}
rows = lambda x: x if isinstance(x, list) else next((v for v in (x or {}).values() if isinstance(v, list)), [])
def get(path, **q):
    for i in range(6):
        with LK: time.sleep(max(0, 3.6 - (time.time() - last[0]))); last[0] = time.time()
        try:
            r = urllib.request.Request(f'https://api.oddspapi.io/v4/{path}?' + urllib.parse.urlencode({**q, 'apiKey': K}), headers={'User-Agent': 'nfl-gameday-research', 'Accept': 'application/json'})
            with urllib.request.urlopen(r, timeout=180) as h: return json.load(h)
        except urllib.error.HTTPError as e:
            b = e.read(300).decode('utf8', 'replace').replace(K or '\0', '***')
            if e.code == 429: time.sleep(5 * (i + 1)); continue
            print(path, 'HTTP', e.code, b[:200])
            if e.code < 500: return None
        except Exception as e: print(path, type(e).__name__)
        time.sleep(4 * (i + 1))
def player_names():
    nm = {}
    for k, v in (get('participants', sportId=14) or {}).items():
        if isinstance(v, str) and ', ' in v: nm[str(int(k) - 10 ** 12) if int(k) > 10 ** 12 else k] = v
    for t in ((get('players', sportId=14) or {}).get('participants') or {}).values():
        for q in t.get('players', []): nm[str(q['playerId'])] = q['playerName']
    return nm
def markets():
    """marketId -> (stat, line, includes overtime, {outcomeId: over|under})"""
    out = {}
    for m in rows(get('markets', sportId=14)):
        n = m.get('marketName') or ''
        for k, s in STAT.items():
            if n in (f'Over Under Player {k}', f'Over Under Player {k} (incl. overtime)') and m.get('handicap') is not None:
                o = {str(x.get('outcomeId')): str(x.get('outcomeName', '')).lower() for x in m.get('outcomes') or []}; out[str(m['marketId'])] = (s, float(m['handicap']), 'overtime' in n, o)
    return out
def main(gf, out, cap=9999):
    if not K: raise SystemExit('::error::ODDSPAPI_KEY is not set')
    have = {json.loads(x)['game_id'] for x in open(out)} if os.path.exists(out) else set(); now = dt.datetime.now(UTC); G = {}
    for g in csv.DictReader(open(gf)):
        if g['gameday'] < '2026-01-01' or g['game_type'] != 'REG' or g['home_score'] in ('', 'NA'): continue
        k = dt.datetime.strptime(g['gameday'] + ' ' + g['gametime'], '%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('America/New_York')).astimezone(UTC)
        if k + dt.timedelta(hours=6) < now and (g['season'] == '2025' or int(g['week']) >= 3): G[(NAME[g['home_team']], NAME[g['away_team']], k.date())] = (g['game_id'], k)
    todo = {k: v for k, v in G.items() if v[0] not in have}; print('games', len(G), 'saved', len(have), 'to pull', len(todo))
    if not todo: return
    fx = {}; days = sorted({k[2] for k in todo}); d = days[0]
    while d <= days[-1]:
        for f in rows(get('fixtures', sportId=14, tournamentId=31, **{'from': str(d - dt.timedelta(days=1)), 'to': str(d + dt.timedelta(days=8))})):
            t = dt.datetime.fromisoformat(f['startTime'].replace('Z', '+00:00'))
            for a, b in ((f['participant1Name'], f['participant2Name']), (f['participant2Name'], f['participant1Name'])):
                for z in (-1, 0, 1): fx[(a, b, t.date() + dt.timedelta(days=z))] = f['fixtureId']
        d = next((x for x in days if x > d + dt.timedelta(days=7)), days[-1] + dt.timedelta(days=1))
    M = markets(); print('fixtures matched', sum(k in fx for k in todo), 'of', len(todo), '| prop lines known', len(M)); n = miss = 0
    with open(out, 'a') as f:
        for key, (gid, ko) in sorted(todo.items(), key=lambda x: x[1][1], reverse=True):
            if n >= cap: break
            if key not in fx: miss += 1; print('no fixture', gid); continue
            h = get('historical-odds', fixtureId=fx[key], bookmakers='draftkings,fanduel')
            if not h: miss += 1; print('no history', gid); continue
            P = []
            for bk, d in (h.get('bookmakers') or {}).items():
                for snap, T in (('bet', ko - dt.timedelta(hours=20)), ('close', ko - dt.timedelta(minutes=15))):
                    best = {}; ts = T.strftime('%Y-%m-%dT%H:%M:%S')
                    for mid, m in d.get('markets', {}).items():
                        if mid not in M: continue
                        st, line, ot, side = M[mid]; q = {}
                        for oid, o in m.get('outcomes', {}).items():
                            for pid, s in o.get('players', {}).items():
                                if pid == '0': continue
                                c = [x for x in s if x['createdAt'][:19] <= ts]
                                if c: x = max(c, key=lambda x: x['createdAt']); q.setdefault(pid, {})[side.get(oid)] = (x['price'], x['createdAt'][:19], x.get('active'))
                        for pid, v in q.items():
                            if 'over' in v and 'under' in v and v['over'][2] is not False and v['under'][2] is not False and min(v['over'][0], v['under'][0]) > 1.01:
                                a, b = 1 / v['over'][0], 1 / v['under'][0]
                                if not 1.0 <= a + b <= 1.2: continue
                                z = (abs(a / (a + b) - .5), line, v['over'][0], v['under'][0], max(v['over'][1], v['under'][1])); u = best.get((pid, st, ot))
                                if u is None or z < u: best[(pid, st, ot)] = z
                    P += [[bk, snap, pid, st, int(ot), *z[1:]] for (pid, st, ot), z in best.items()]
            f.write(json.dumps(dict(game_id=gid, fixture=fx[key], kickoff=ko.isoformat(), odds=P)) + '\n'); f.flush(); n += 1
            if n % 10 == 0 or n < 4: print(n, gid, len(P), 'balanced lines', flush=True)
    print('pulled', n, 'missing', miss)
    ids = {str(o[2]) for x in map(json.loads, open(out)) for o in x['odds']}; nm = player_names()
    json.dump({k: nm[k] for k in ids if k in nm}, open(out + '.names', 'w')); print('names', len([k for k in ids if k in nm]), 'of', len(ids))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 9999)
