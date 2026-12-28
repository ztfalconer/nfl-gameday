"""One-game check of OddsPapi's free history: does it include NFL player props with both sides priced? Prints a summary only, never the key or the raw data."""
import os, sys, json, time, datetime as dt, urllib.request, urllib.parse, urllib.error, collections
K = os.environ.get('ODDSPAPI_KEY', '').strip()
if not K: print('::error::ODDSPAPI_KEY is not set in this repository'); sys.exit(1)
def get(path, **q):
    for i in range(4):
        time.sleep(4.8)
        try:
            r = urllib.request.Request(f'https://api.oddspapi.io/v4/{path}?' + urllib.parse.urlencode({**q, 'apiKey': K}), headers={'User-Agent': 'nfl-gameday-research', 'Accept': 'application/json'})
            with urllib.request.urlopen(r, timeout=120) as h: return json.load(h)
        except urllib.error.HTTPError as e:
            b = e.read(400).decode('utf8', 'replace').replace(K, '***'); print(path, 'HTTP', e.code, b)
            if e.code != 429: return None
        except Exception as e: print(path, type(e).__name__, str(e).replace(K, '***')[:200])
rows = lambda x: x if isinstance(x, list) else next((v for v in (x or {}).values() if isinstance(v, list)), [])
t = dt.date.today(); fx = rows(get('fixtures', sportId=14, tournamentId=31, **{'from': str(t - dt.timedelta(days=9)), 'to': str(t - dt.timedelta(days=1))}))
print('fixtures', len(fx), 'status', dict(collections.Counter(str(f.get('statusId')) for f in fx)))
if not fx: sys.exit('no fixtures returned')
print('fixture fields', sorted(fx[0])); f = next((f for f in fx if f.get('statusId') == 2), fx[0]); print('test game', {k: v for k, v in f.items() if any(s in k.lower() for s in ('name', 'start', 'status', 'fixtureid'))})
mk = {str(m['marketId']): m for m in rows(get('markets', sportId=14)) if 'marketId' in m}; print('markets known', len(mk))
h = get('historical-odds', fixtureId=f['fixtureId'], bookmakers='draftkings,fanduel')
if not h: sys.exit('no history returned')
print('history fields', sorted(h)); ok = False
for b, d in (h.get('bookmakers') or {}).items():
    c = collections.defaultdict(lambda: [0, set(), 0, '9', '0', set()]); ms = d.get('markets', {}); print(b, 'markets', len(ms))
    for mid, m in ms.items():
        n = mk.get(mid, {}).get('marketName', '?')
        for oid, o in m.get('outcomes', {}).items():
            for pid, s in o.get('players', {}).items():
                if pid == '0' or not s: continue
                x = c[n]; x[0] += 1; x[1].add(pid); x[2] += len(s); ts = [q['createdAt'] for q in s if q.get('createdAt')]; x[3] = min([x[3]] + ts); x[4] = max([x[4]] + ts); x[5].add((pid, mk.get(mid, {}).get('handicap')))
                if len(x[1]) == 1 and x[0] == 1: print('   sample', n, 'fields', sorted(s[0]))
    for n, x in sorted(c.items(), key=lambda z: -z[1][0])[:25]: print(f'   {n}: {len(x[1])} players, {len(x[5])} lines, {x[2]} price changes, {x[3][:16]} to {x[4][:16]}'); ok |= 'Over Under' in n and ('Yards' in n or 'Receptions' in n)
print('RESULT:', 'player props with over/under prices are included' if ok else 'no over/under player props found')
pid = next((p for d in (h.get('bookmakers') or {}).values() for m in d.get('markets', {}).values() for o in m.get('outcomes', {}).values() for p in o.get('players', {}) if p != '0'), None)
if pid: p = get('players', playerIds=pid, sportId=14); print('player lookup', str(p)[:300])
