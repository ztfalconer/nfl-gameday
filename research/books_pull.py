"""Free multi-book prop prices (OddsPapi history; does not use the monthly quota). Every live two-sided line and touchdown price at three moments.
Usage: python books_pull.py <games.csv> <books.jsonl> [max games]"""
import sys, os, json, datetime as dt, csv; from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
import oddspapi_pull as O; from props_pull import NAME
GROUPS = ['draftkings,fanduel,pinnacle', 'kalshi,novig.us,betmgm', 'caesars,bet365-nj,fanatics', 'betrivers,espnbet,circasports']; SNAPS = {'20h': 1200, '3h': 180, 'close': 15}
def at(s, ts):
    c = [x for x in s if x['createdAt'][:19] <= ts]
    if not c: return None
    x = max(c, key=lambda x: x['createdAt']); return x['price'] if x.get('active') is not False and x['price'] and x['price'] > 1.005 else None
def main(gf, out, cap):
    have = {json.loads(x)['game_id'] for x in open(out)} if os.path.exists(out) else set(); now = dt.datetime.now(O.UTC); G = {}
    for g in csv.DictReader(open(gf)):
        if g['season'] != '2026' or g['home_score'] in ('', 'NA') or int(g['week']) < 3 or g['game_id'] in have: continue
        k = dt.datetime.strptime(g['gameday'] + ' ' + g['gametime'], '%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('America/New_York')).astimezone(O.UTC)
        if k + dt.timedelta(hours=6) < now: G[g['game_id']] = (NAME[g['home_team']], NAME[g['away_team']], k)
    print('saved', len(have), 'to pull', len(G), flush=True)
    if not G: return names(out)
    fx = {}; days = sorted({v[2].date() for v in G.values()}); d = days[0]
    while d <= days[-1]:
        for f in O.rows(O.get('fixtures', sportId=14, tournamentId=31, **{'from': str(d - dt.timedelta(days=1)), 'to': str(d + dt.timedelta(days=8))})):
            t = dt.datetime.fromisoformat(f['startTime'].replace('Z', '+00:00'))
            for a, b in ((f['participant1Name'], f['participant2Name']), (f['participant2Name'], f['participant1Name'])): fx.setdefault((a, b), []).append((t, f['fixtureId']))
        d = next((x for x in days if x > d + dt.timedelta(days=7)), days[-1] + dt.timedelta(days=1))
    M = O.markets(); TD = {}
    for m in O.rows(O.get('markets', sportId=14)):
        if m.get('marketName') in ('Player To Score TD (incl. overtime)', 'Player To Score TD'):
            s = {str(o['outcomeId']): {'yes': 'over', '1+': 'over', 'no': 'under'}.get(str(o['outcomeName']).lower()) for o in m['outcomes']}; TD[str(m['marketId'])] = {k: v for k, v in s.items() if v}
    n = 0; f = open(out, 'a'); ex = ThreadPoolExecutor(4)
    for gid, (hm, aw, ko) in sorted(G.items(), key=lambda x: x[1][2], reverse=True):
        if n >= cap: break
        z = [i for t, i in fx.get((hm, aw), []) if abs((t - ko).total_seconds()) < 2 * 86400]
        if not z: print('no fixture', gid); continue
        P = []; seen = set()
        for h in ex.map(lambda grp: O.get('historical-odds', fixtureId=z[0], bookmakers=grp), GROUPS):
            for bk, d in ((h or {}).get('bookmakers') or {}).items():
                seen.add(bk); best = {}
                for mid, m in d.get('markets', {}).items():
                    if mid in M: st, line, ot, side = M[mid]
                    elif mid in TD: st, line, ot, side = 'td', .5, True, TD[mid]
                    else: continue
                    for oid, o in m.get('outcomes', {}).items():
                        if side.get(oid) not in ('over', 'under'): continue
                        for pid, s in o.get('players', {}).items():
                            if pid == '0': continue
                            for sn, mn in SNAPS.items():
                                p = at(s, (ko - dt.timedelta(minutes=mn)).strftime('%Y-%m-%dT%H:%M:%S'))
                                if p: best.setdefault((sn, pid, st, line, int(ot)), {})[side[oid]] = p
                for (sn, pid, st, line, ot), q in best.items():
                    if (st == 'td' and 'over' in q) or ('over' in q and 'under' in q): P.append([bk, sn, pid, st, line, ot, q['over'], q.get('under')])
        if len(seen) < 6: print('too few books, will retry next run', gid, len(seen)); continue
        f.write(json.dumps(dict(game_id=gid, odds=P)) + '\n'); f.flush(); n += 1
        if n % 10 == 0 or n < 3: print(n, gid, 'books', len(seen), 'quotes', len(P), flush=True)
    f.close(); names(out)
def names(out):
    nm = O.player_names()
    if nm:
        old = json.load(open(out + '.names')) if os.path.exists(out + '.names') else {}; ids = {str(o[2]) for x in open(out) for o in json.loads(x)['odds']}; old.update({k: nm[k] for k in ids if k in nm}); json.dump(old, open(out + '.names', 'w')); c = [str(o[2]) for x in open(out) for o in json.loads(x)['odds']]; print('names', len(old), 'of', len(ids), '| quotes without a name %.1f%%' % (100 * sum(i not in old for i in c) / len(c)))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 9999)
