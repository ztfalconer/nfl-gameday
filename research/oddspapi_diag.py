"""Counts only: how many two-sided prop quotes are live at various times before kickoff, and why others drop out."""
import sys, os, collections, datetime as dt; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import oddspapi_pull as O
M = O.markets(); fs = O.rows(O.get('fixtures', sportId=14, tournamentId=31, **{'from': '2026-12-19', 'to': '2026-12-28'}))
for f in fs[:40:14]:
    ko = dt.datetime.fromisoformat(f['startTime'].replace('Z', '+00:00')); h = O.get('historical-odds', fixtureId=f['fixtureId'], bookmakers='draftkings,fanduel'); print(f['participant1Name'], ko, f.get('trueStartTime'))
    for bk, d in (h or {}).get('bookmakers', {}).items():
        for mins in (1200, 300, 120, 90, 60, 30, 15, 5, 1, 0, -10):
            ts = (ko - dt.timedelta(minutes=mins)).strftime('%Y-%m-%dT%H:%M:%S'); c = collections.Counter()
            for mid, m in d['markets'].items():
                if mid not in M: continue
                for oid, o in m['outcomes'].items():
                    for pid, s in o['players'].items():
                        z = [x for x in s if x['createdAt'][:19] <= ts]; x = max(z, key=lambda x: x['createdAt']) if z else None
                        c['none' if x is None else f"active={x.get('active')},{'price' if x['price'] and x['price'] > 1.01 else 'noprice'}"] += 1
            print(' ', bk, f'{mins} min', dict(c))
