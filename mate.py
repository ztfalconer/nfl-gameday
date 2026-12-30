import json,csv,re,unicodedata,collections,datetime as dt,numpy as np,pandas as pd
rng=np.random.default_rng(3)
def nn(s): s=unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower();s=re.sub(r"[.'’]",'',s);s=re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',s);return re.sub('[^a-z]','',s)
def flip(s): a=s.split(',');return nn(a[1]+' '+a[0]) if len(a)==2 else nn(s)
names={k:flip(v) for k,v in json.load(open('/tmp/v/books.jsonl.names')).items()}
M={'LA':'LAR','WAS':'WSH'};GI={};W=json.load(open('/tmp/wx.json'));SC={}
for r in csv.DictReader(open('/tmp/games.csv')):
    if r['season']=='2026':GI[(M.get(r['home_team'],r['home_team']),M.get(r['away_team'],r['away_team']))]=r;SC[r['game_id']]=r
H=collections.defaultdict(list)   # player -> [(date, game_id, stats)]
for g in json.load(open('/tmp/g26.json')):
    h,a=(g['abbr'],g['opp']) if g['home'] else (g['opp'],g['abbr']);r=GI.get((h,a))
    if not r or g['stype']!=2:continue
    for p in g['players'].values():
        ps,ru,re_=p.get('pass'),p.get('rush'),p.get('rec')
        if not(ps or ru or re_):continue
        H[nn(p['n'])].append((g['date'],r['game_id'],dict(pass_yds=ps['yds'] if ps else None,rush_yds=(ru or {}).get('yds',0),rec_yds=(re_ or {}).get('yds',0),rec=(re_ or {}).get('rec',0),td=(ru or {}).get('td',0)+(re_ or {}).get('td',0))))
for v in H.values():v.sort()
def wx(gid):
    r=SC[gid];home=M.get(r['home_team'],r['home_team']);home='NYJ' if home=='NYG' else home
    if r['roof'] in('dome','closed') or home not in W or r['location']!='Home':return 0,0,0
    s=W[home]['2026'];k=dt.datetime.strptime(r['gameday']+' '+r['gametime'],'%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone(dt.timedelta(hours=-4 if r['gameday']<'2026-11-01' else -5)));i=int((k.timestamp()-s['t0'])//3600);q=lambda c:[x or 0 for x in s[c][i:i+4]]
    return (sum(q('P')),float(np.mean(q('W'))),sum(q('S'))) if len(q('P'))==4 else (0,0,0)
rows=[]
for g in map(json.loads,open('/tmp/v/books.jsonl')):
    gid=g['game_id'];R,Wd,Sn=wx(gid)
    for bk,sn,pid,st,line,ot,o,u in g['odds']:
        if bk not in('draftkings','fanduel') or sn!='20h' or line%1==0 or not ot:continue
        n=names.get(pid);h=H.get(n)
        if not h:continue
        me=[x for x in h if x[1]==gid]
        if not me:continue
        y=me[0][2].get(st);past=[x[2].get(st) for x in h if x[0]<me[0][0]];past=[v for v in past if v is not None]
        if y is None:continue
        rows.append((gid,int(SC[gid]['week']),n,st,bk,line,o,u,y>line,sum(v>line for v in past),len(past),sum(v>line for v in past[-5:]),R,Wd,Sn))
Q=pd.DataFrame(rows,columns='game week pl st bk line o u y h n h5 rain wind snow'.split());print(len(Q),Q.game.nunique(),Q.st.value_counts().to_dict(),'two-sided',Q.u.notna().groupby(Q.st).mean().round(2).to_dict())
Q['fair']=np.where(Q.u.notna(),(1/Q.o)/(1/Q.o+1/Q.u),.94/Q.o)
lo=lambda p:np.log(np.clip(p,.02,.98)/(1-np.clip(p,.02,.98)))
def boot(v,g,B=1500):
    d=pd.DataFrame({'v':v,'g':g}).groupby('g').v.agg(['sum','size']);a,b=d['sum'].values,d['size'].values;i=rng.integers(0,len(a),(B,len(a)));m=a[i].sum(1)/b[i].sum(1);return a.sum()/b.sum(),*np.percentile(m,[2.5,97.5])
def logit(X,b,y,l2=1):
    w=np.zeros(X.shape[1])
    for _ in range(30):
        p=1/(1+np.exp(-(b+X@w)));w-=np.linalg.solve((X*(p*(1-p))[:,None]).T@X+l2*np.eye(len(w)),X.T@(p-y)+l2*w)
    return w
def fit(d,cols):
    X=d[cols].values.astype(float);b=lo(d.fair.values);y=d.y.values.astype(float);w=logit(X,b,y);G=d.game.values;U=np.unique(G);ix={u:np.where(G==u)[0] for u in U};B=[]
    for _ in range(200):
        i=np.concatenate([ix[u] for u in rng.choice(U,len(U))]);B.append(logit(X[i],b[i],y[i]))
    return w,np.percentile(B,2.5,0),np.percentile(B,97.5,0)
D=Q[(Q.n>=5)&Q.fair.between(.12,.88)].copy();D['hr']=(D.h+4*D.fair)/(D.n+4);D['hr5']=(D.h5+4*D.fair)/(np.minimum(D.n,5)+4);D['dh']=lo(D.hr)-lo(D.fair);D['d5']=lo(D.hr5)-lo(D.fair)
main=D.assign(c=abs(D.fair-.5)).sort_values('c').drop_duplicates(['game','pl','st'])

b=Q[Q.fair.between(.2,.8)]
for (bk,st),x in b.groupby(['bk','st']):
    m,l,h=boot(x.y.astype(float)-x.fair,x.game.values);print(f"LAB {bk:10s} {st:9s} n {len(x):6d} games {x.game.nunique():4d} fair {x.fair.mean():.0%} hit {x.y.mean():.0%} diff {100*m:+.1f} [{100*l:+.1f},{100*h:+.1f}]")
w=Q.pivot_table(index=['game','pl','st','line'],columns='bk',values='fair',aggfunc='first').dropna().reset_index();w['d']=w.fanduel-w.draftkings;g=w.groupby(['game','pl','st']).d.median();print('LAB share 10+ points apart',(g.abs()>.1).groupby('st').mean().round(3).to_dict())
