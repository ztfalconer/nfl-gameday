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

# 1 = moved up behind a missing top receiver, 2 = behind a missing lead back, using earlier games only
ROLE=collections.defaultdict(dict);TT=collections.defaultdict(list)
for g in json.load(open('/tmp/g26.json')):
    if g['stype']==2:TT[g['abbr']].append(g)
for t,L in TT.items():
    L.sort(key=lambda g:g['date']);S=collections.defaultdict(dict)
    for i,g in enumerate(L):
        for v in g['players'].values():S[nn(v['n'])][i]=((v.get('rec') or {}).get('tgt',0) or 0,(v.get('rush') or {}).get('car',0) or 0,(v.get('pass') or {}).get('a',0) or 0)
    for i in range(3,len(L)):
        g=L[i];h,a=(g['abbr'],g['opp']) if g['home'] else (g['opp'],g['abbr']);r=GI.get((h,a))
        if not r:continue
        P={p:np.mean([v[j] for j in range(max(0,i-8),i) if j in v],0) for p,v in S.items() if sum(j in v for j in range(max(0,i-8),i))>=3 and sum(j in v for j in range(i-3,i))>=2}
        tg=sorted(P,key=lambda p:-P[p][0])[:6];cr=sorted(P,key=lambda p:-P[p][1])[:3]
        for q in tg[:2]:
            if i not in S[q] and P[q][0]>=6:
                for p in tg:
                    if p!=q and i in S[p]:ROLE[r['game_id']][p]=1
        if cr and i not in S[cr[0]] and P[cr[0]][1]>=9 and P[cr[0]][2]<5:
            for p in cr[1:3]:
                if i in S[p]:ROLE[r['game_id']][p]=2
rows=[]
for g in map(json.loads,open('/tmp/v/books.jsonl')):
    gid=g['game_id'];F=ROLE.get(gid,{})
    for bk,sn,pid,st,line,ot,o,u in g['odds']:
        if bk not in('draftkings','fanduel') or sn!='20h' or line%1==0 or not ot:continue
        n=names.get(pid);h=H.get(n)
        if not h:continue
        me=[x for x in h if x[1]==gid]
        if not me:continue
        y=me[0][2].get(st);past=[x[2].get(st) for x in h if x[0]<me[0][0]];past=[v for v in past if v is not None]
        if y is None:continue
        rows.append((gid,int(SC[gid]['week']),n,st,bk,line,o,u,y>line,sum(v>line for v in past),len(past),sum(v>line for v in past[-5:]),F.get(n,0),))
Q=pd.DataFrame(rows,columns='game week pl st bk line o u y h n h5 role'.split());print(len(Q),Q.game.nunique(),Q.st.value_counts().to_dict(),'two-sided',Q.u.notna().groupby(Q.st).mean().round(2).to_dict())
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

T=Q[Q.fair.between(.1,.9)].copy();T=T.assign(c=abs(T.fair-.5)).sort_values('c').drop_duplicates(['game','pl','st']);T['wr']=(T.role==1).astype(float);T['rb']=(T.role==2).astype(float)
print('\nafter a teammate is out: do overs beat the price? (log-odds beyond the price; 0 = already priced in)')
for s in(['rec','rec_yds'],['rec_yds'],['rec'],['rush_yds'],['td']):
    for c in('wr','rb'):
        d=T[T.st.isin(s)];x=d[d[c]>0]
        if len(x)>=15:
            w,a,b=fit(d,[c]);z=x[x.u.notna()] if s!=['td'] else x;m,l,u=boot(np.where(x.y,x.o-1,-1.),x.game.values);print(f"  {'+'.join(s):12s} {'top receiver out' if c=='wr' else 'lead back out'} n {len(x)} games {x.game.nunique()} price said {x.fair.mean():.0%} hit {x.y.mean():.0%} | {w[0]:+.2f} [{a[0]:+.2f},{b[0]:+.2f}] | betting every over ROI {100*m:+.1f}% [{100*l:+.0f},{100*u:+.0f}]")

print('\nis the bump in the price yet? top receiver out, receiving bets, by how the price compares with his own season record at that number')
d=T[(T.role==1)&T.st.isin(['rec','rec_yds'])&(T.n>=4)].copy();d['rate']=(d.h+2*.5)/(d.n+2);d['gap']=d.fair-d.rate
b=T[(T.role==0)&T.st.isin(['rec','rec_yds'])&(T.n>=4)].copy();b['rate']=(b.h+1)/(b.n+2);b['gap']=b.fair-b.rate
for nm,q in(('teammate out',d),('nobody out',b)):
    for lab,z in(('price BELOW his record (book not expecting more)',q[q.gap<-.05]),('price about his record',q[q.gap.abs()<=.05]),('price ABOVE his record (book expects more)',q[q.gap>.05])):
        if len(z)>=12:
            m,l,u=boot(np.where(z.y,z.o-1,-1.),z.game.values);print(f"  {nm:12s} {lab:50s} n {len(z)} games {z.game.nunique()} record {z.rate.mean():.0%} price {z.fair.mean():.0%} hit {z.y.mean():.0%} ROI {100*m:+.1f}% [{100*l:+.0f},{100*u:+.0f}]")
A=Q[(Q.role==1)&(Q.st=='rec')&Q.n.ge(4)].copy();A['need']=A.line+.5;print('  catches: second and third receivers, alternate overs one above the main line');M_=T[(T.role==1)&(T.st=='rec')][['game','pl','line']].rename(columns={'line':'ml'});A=A.merge(M_,on=['game','pl']);z=A[A.line==A.ml+1].sort_values('o',ascending=False).drop_duplicates(['game','pl'])
if len(z)>=12:m,l,u=boot(np.where(z.y,z.o-1,-1.),z.game.values);print(f"  n {len(z)} price {z.fair.mean():.0%} hit {z.y.mean():.0%} ROI {100*m:+.1f}% [{100*l:+.0f},{100*u:+.0f}]")
