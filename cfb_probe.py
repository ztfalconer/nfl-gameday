import sys,json
sys.path.insert(0,'research');from oddspapi_pull import get,rows
T=rows(get('tournaments',sportId=14));print('T',[(t['tournamentId'],t['tournamentName']) for t in T if 'ncaa' in t['tournamentName'].lower() or 'college' in t['tournamentName'].lower() or 'fbs' in t['tournamentName'].lower()])
R=rows(get('markets',sportId=14));M={str(m['marketId']):m for m in R};print('markets known',len(M))
def look(i,a,b,n=2):
    F=rows(get('fixtures',sportId=14,tournamentId=i,**{'from':a,'to':b}));print('F',i,a,len(F),[(f.get('participant1Name'),f.get('participant2Name'),f.get('startTime')) for f in F][:20])
    for f in F[:n]:
        h=get('historical-odds',fixtureId=f['fixtureId'],bookmakers='draftkings,fanduel') or {}
        for b_,d in (h.get('bookmakers') or {}).items():
            c={}
            for mid,m in d.get('markets',{}).items():
                pl={p for o in m.get('outcomes',{}).values() for p in (o.get('players') or {}) if p!='0'};nm=(M.get(mid,{}).get('marketName') or mid)
                if pl:c.setdefault(nm,set()).update(pl)
            print('H',f.get('participant1Name'),f.get('participant2Name'),b_,'markets',len(d.get('markets',{})),{k:len(v) for k,v in c.items()})
look(27625,'2026-12-18','2026-12-26',3)
for t in T:
    if t['tournamentId'] not in(27625,) and any(w in t['tournamentName'].lower() for w in('regular','fbs')) and 'fcs' not in t['tournamentName'].lower() and 'post' not in t['tournamentName'].lower():look(t['tournamentId'],'2026-11-20','2026-11-28',2)
