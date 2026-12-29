"""Counts only: which books have two-sided player props or touchdown prices in the free history."""
import sys, os, collections, datetime as dt; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import oddspapi_pull as O
raw = O.rows(O.get('markets', sportId=14)); M = O.markets(); td = {str(m['marketId']): m for m in raw if m.get('marketName') in ('Player To Score TD (incl. overtime)', 'Player To Score TD')}
for m in td.values(): print({k: m.get(k) for k in ('marketId', 'marketName', 'handicap', 'outcomes')})
b = O.rows(O.get('bookmakers')); sl = [x.get('slug') if isinstance(x, dict) else x for x in b]; print(len(sl), 'books'); want = ['pinnacle', 'circa', 'betmgm', 'caesars', 'espnbet', 'thescore', 'betrivers', 'fanatics', 'hardrock', 'bet365', 'novig', 'prophetx', 'kalshi', 'polymarket', 'sporttrade', 'bookmaker', 'betonline', 'bovada', 'underdog', 'prizepicks', 'fliff', 'rebet', '4cx']
S = [s for s in sl if s and any(w in s.replace('-', '').replace('.', '').lower() for w in want)]; print(S)
for dts in (('2026-12-19', '2026-12-21'), ('2026-10-10', '2026-10-13')):
    f = O.rows(O.get('fixtures', sportId=14, tournamentId=31, **{'from': dts[0], 'to': dts[1]}))[0]; ko = dt.datetime.fromisoformat(f['startTime'].replace('Z', '+00:00')); print(f['participant1Name'], ko)
    for i in range(0, min(len(S), 45), 3):
        h = O.get('historical-odds', fixtureId=f['fixtureId'], bookmakers=','.join(S[i:i + 3]))
        for bk, d in (h or {}).get('bookmakers', {}).items():
            r = []
            for hr in (20, .25):
                ts = (ko - dt.timedelta(hours=hr)).strftime('%Y-%m-%dT%H:%M:%S'); c = collections.Counter(); pl = set(); t = 0
                for mid, m in d.get('markets', {}).items():
                    if mid not in M and mid not in td: continue
                    q = collections.Counter()
                    for oid, o in m['outcomes'].items():
                        for pid, s in o['players'].items():
                            z = [x for x in s if x['createdAt'][:19] <= ts]
                            if z and max(z, key=lambda x: x['createdAt']).get('active') is not False: q[pid] += 1
                    if mid in td: t += len(q)
                    else:
                        for p, n in q.items():
                            if n == 2: c[M[mid][0]] += 1; pl.add((p, M[mid][0]))
                r.append((hr, 'player-stats', len(pl), 'two-sided lines', sum(c.values()), 'td', t))
            print(' ', bk, r)
