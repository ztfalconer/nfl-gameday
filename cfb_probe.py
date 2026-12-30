
import sys,os,json,datetime as dt
sys.path.insert(0,'research');from oddspapi_pull import get,rows
T=rows(get('tournaments',sportId=14));C=[t for t in T if 'ncaa' in json.dumps(t).lower() or 'college' in json.dumps(t).lower()];print('college tournaments',json.dumps(C)[:600])
for t in C[:3]:
    i=t.get('tournamentId') or t.get('id');F=rows(get('fixtures',sportId=14,tournamentId=i,**{'from':'2026-12-17','to':'2026-12-22'}));print(i,'games Dec 17-22',len(F),[(f.get('participant1Name'),f.get('participant2Name')) for f in F][:14])
    M={str(m['marketId']):m for m in rows(get('markets',sportId=14))}
    for f in F[:2]:
        h=get('historical-odds',fixtureId=f['fixtureId'],bookmakers='draftkings,fanduel') or {}
        for b,d in (h.get('bookmakers') or {}).items():
            n={};
            for mid,m in d.get('markets',{}).items():
                pl=any(o.get('players') and any(p!='0' for p in o['players']) for o in m.get('outcomes',{}).values())
                if pl:k=(M.get(mid,{}).get('marketName') or mid);n[k]=n.get(k,0)+1
            print(f.get('participant1Name'),b,'markets',len(d.get('markets',{})),'player',dict(list(n.items())[:14]))
    break
