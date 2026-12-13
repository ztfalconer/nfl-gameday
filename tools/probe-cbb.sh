#!/bin/bash
# One-off: save real ESPN men's college basketball responses so the app can be built against them.
set -e
B=https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball
mkdir -p probe && cd probe
curl -sf "$B/scoreboard" -o sb-default.json
curl -sf "$B/scoreboard?groups=50&limit=400" -o sb-all.json
# a finished game and a live/upcoming one from the full slate, plus MSU and ASU schedules
python3 - <<'PY'
import json,subprocess
B="https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
d=json.load(open('sb-all.json'));ev=d.get('events',[])
print('events',len(ev))
pick={}
for e in ev:
    st=e['status']['type']['state']
    pick.setdefault(st,e['id'])
for st,i in pick.items():
    subprocess.run(['curl','-sf',f'{B}/summary?event={i}','-o',f'sum-{st}.json'])
teams={}
for e in ev:
    for c in e['competitions'][0]['competitors']:
        t=c['team'];teams[t.get('abbreviation')]=(t.get('id'),t.get('displayName'),c.get('curatedRank'))
for k in ['MSU','ASU','MICH','ARIZ']:
    print(k,teams.get(k))
json.dump(teams,open('teams.json','w'))
PY
for id in 127 9; do curl -sf "$B/teams/$id/schedule" -o sched-$id.json || true; curl -sf "$B/teams/$id" -o team-$id.json || true; done
curl -sf "$B/rankings" -o rankings.json || true
ls -la
