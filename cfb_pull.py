import sys,json,time,re,unicodedata,threading,collections,datetime as dt,urllib.request,concurrent.futures as cf
sys.path.insert(0,'research');from oddspapi_pull import get,rows,player_names
UTC=dt.timezone.utc;T0=time.time();OUT='/tmp/v/cfb.jsonl'
nn=lambda s:re.sub('[^a-z]','',unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower())
def J(u):
    for i in range(4):
        try:return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=40))
        except Exception as e:time.sleep(2*(i+1))
    return {}
B='https://site.api.espn.com/apis/site/v2/sports/football/college-football/'
E={};wk=[f'seasontype=2&week={w}' for w in range(1,17)]+['seasontype=3&week=1']
for w in wk:
    for e in J(f'{B}scoreboard?groups=80&limit=400&dates=2026&{w}').get('events',[]):
        c=e['competitions'][0]
        if e['status']['type']['completed']:E[e['id']]=dict(id=e['id'],date=e['date'],neutral=c.get('neutralSite'),venue=c.get('venue'),cfp='Playoff' in json.dumps(c.get('notes') or []),t={x['homeAway']:(x['team']['id'],x['team']['displayName'],x.get('curatedRank',{}).get('current',99)) for x in c['competitors']})
print('finished FBS games',len(E),'playoff',sum(x['cfp'] for x in E.values()))
CFP={x['t'][s][0] for x in E.values() if x['cfp'] for s in('home','away')};print('playoff teams so far',[x['t'][s][1] for x in E.values() if x['cfp'] for s in('home','away')])
for t in J(B+'scoreboard?groups=80&limit=400').get('events',[]):
    if 'Playoff' in json.dumps(t['competitions'][0].get('notes') or []):CFP|={c['team']['id'] for c in t['competitions'][0]['competitors']}
# box scores: every player line, used for results and season records
def box(e):
    s=J(f"{B}summary?event={e['id']}");P={}
    for tm in (s.get('boxscore') or {}).get('players',[]):
        for g in tm.get('statistics',[]):
            if g['name'] not in('passing','rushing','receiving'):continue
            for a in g.get('athletes',[]):
                d=dict(zip(g['keys'],a['stats']));k=a['athlete']['displayName'];p=P.setdefault(k,{'t':tm['team']['id']});f=lambda x:float(x) if re.match(r'^-?[\d.]+$',str(x)) else 0
                if g['name']=='passing':p.update(pass_yds=f(d.get('passingYards',0)),ptd=f(d.get('passingTouchdowns',0)))
                if g['name']=='rushing':p.update(rush_yds=f(d.get('rushingYards',0)),rtd=f(d.get('rushingTouchdowns',0)),car=f(d.get('rushingAttempts',0)))
                if g['name']=='receiving':p.update(rec_yds=f(d.get('receivingYards',0)),rec=f(d.get('receptions',0)),retd=f(d.get('receivingTouchdowns',0)),tgt=f(d.get('receivingTargets',0)))
    return e['id'],P
with cf.ThreadPoolExecutor(8) as X:
    for i,P in X.map(box,E.values()):E[i]['p']=P
json.dump(E,open('/tmp/v/cfb_box.json','w'));print('box scores',sum(bool(x.get('p')) for x in E.values()))
json.dump(player_names(),open('/tmp/v/cfb.names','w'))
S={'Rush Yards':'rush_yds','Receiving Yards':'rec_yds','Receptions':'rec','Pass Yards':'pass_yds'};M={}
for m in rows(get('markets',sportId=14)):
    n=(m.get('marketName') or '').replace(' (incl. overtime)','');o={str(x.get('outcomeId')):str(x.get('outcomeName','')).lower() for x in m.get('outcomes') or []}
    for k,s in S.items():
        if n==f'Over Under Player {k}' and m.get('handicap') is not None:M[str(m['marketId'])]=(s,float(m['handicap']),o)
    if n=='Player To Score TD':M[str(m['marketId'])]=('td',.5,o)
print('markets',len(M),collections.Counter(v[0] for v in M.values()))
FX={}
for tid,a,b in((27653,'2026-09-08','2026-12-14'),(27625,'2026-12-12','2026-12-30')):
    d=dt.date.fromisoformat(a)
    while d<dt.date.fromisoformat(b):
        for f in rows(get('fixtures',sportId=14,tournamentId=tid,**{'from':str(d),'to':str(d+dt.timedelta(days=9))})):FX[(nn(f['participant1Name']),nn(f['participant2Name']),f['startTime'][:10])]=f['fixtureId']
        d+=dt.timedelta(days=9)
def fid(e):
    k=dt.datetime.fromisoformat(e['date'].replace('Z','+00:00')).date();h,a=nn(e['t']['home'][1]),nn(e['t']['away'][1])
    for z in(0,-1,1):
        for x,y in((h,a),(a,h)):
            v=FX.get((x,y,str(k+dt.timedelta(days=z))))
            if v:return v
L=[(e,fid(e)) for e in E.values() if e['date']>='2026-09-08'];print('fixtures',len(FX),'matched',sum(bool(f) for _,f in L),'of',len(L))
pr=lambda e:(-e['cfp'],-(e['t']['home'][0] in CFP or e['t']['away'][0] in CFP),min(e['t']['home'][2],e['t']['away'][2]),-int(e['id']));L=sorted([x for x in L if x[1]],key=lambda x:pr(x[0]));n=q=0
with open(OUT,'w') as f:
    for e,i in L:
        if time.time()-T0>95*60:break
        h=get('historical-odds',fixtureId=i,bookmakers='draftkings,fanduel');n+=1
        if not h:continue
        ko=dt.datetime.fromisoformat(e['date'].replace('Z','+00:00'));P=[]
        for bk,d in (h.get('bookmakers') or {}).items():
            for sn,hr in(('bet',5),('close',.4)):
                ts=(ko-dt.timedelta(hours=hr)).strftime('%Y-%m-%dT%H:%M:%S')
                for mid,m in d.get('markets',{}).items():
                    if mid not in M:continue
                    st,line,o=M[mid];z={}
                    for oid,x in m.get('outcomes',{}).items():
                        for pid,s in (x.get('players') or {}).items():
                            last=None
                            for r in sorted(s,key=lambda r:r.get('createdAt','')):
                                if r.get('createdAt','')[:19]<=ts:last=r
                            if last and last.get('active',True) and last.get('price'):z.setdefault(pid,{})[o.get(oid,'')]=last['price']
                    for pid,v in z.items():
                        ov=v.get('over') or v.get('yes');un=v.get('under') or v.get('no')
                        if ov:P.append([bk,sn,pid,st,line,ov,un])
        q+=len(P);f.write(json.dumps({'id':e['id'],'odds':P})+'\n');f.flush()
        if n%50==0:print(n,'games',q,'prices',round((time.time()-T0)/60),'min',flush=True)
print('done',n,'games',q,'prices')
