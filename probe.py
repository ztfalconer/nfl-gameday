import json,urllib.request as u,re,collections
B='https://site.api.espn.com/apis/site/v2/sports/'
def j(x):
    return json.load(u.urlopen(u.Request(B+x,headers={'User-Agent':'Mozilla/5.0'}),timeout=30))
for lg,ds in (('football/nfl',['20261227','20270103']),('football/college-football',['20261219','20261231']),('basketball/nba',['20261229','20261230']),('basketball/mens-college-basketball',['20261229','20261230']),('hockey/nhl',['20261229','20261230'])):
    for d in ds:
        try: ev=j(f'{lg}/scoreboard?dates={d}').get('events',[])
        except Exception as e: print(lg,d,e);continue
        st=collections.Counter();notes=[];plays=[];dnp=[]
        for e in ev[:5]:
            try:s=j(f"{lg}/summary?event={e['id']}")
            except Exception as x: print('x',x);continue
            for t in s.get('injuries',[]):
                for i in t.get('injuries',[]):
                    st[(i.get('status'),(i.get('type') or {}).get('abbreviation'))]+=1
                    if len(notes)<2:notes.append(json.dumps(i)[:500])
            for t in s.get('boxscore',{}).get('players',[]):
                for g in t.get('statistics',[]):
                    for a in g.get('athletes',[]):
                        if a.get('didNotPlay'):dnp.append((a['athlete']['displayName'],a.get('reason'),a.get('active'),a.get('ejected')))
            P=[p for dr in (s.get('drives') or {}).get('previous',[]) for p in dr.get('plays',[])]+s.get('plays',[])
            for p in P:
                if re.search(r'injur|return',p.get('text') or '',re.I) and re.search('injur',p.get('text') or '',re.I):plays.append(p['text'][-230:])
        print('==',lg,d,len(ev),dict(st));[print('  ',n) for n in notes];print('  dnp',len(dnp),dnp[:6]);print('  plays',len(plays));[print('    ',p) for p in plays[:14]]
