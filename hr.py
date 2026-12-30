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
print('\n1. does season hit rate add to the price? weight 0 = nothing, 1 = believe the hit rate (weeks with 5+ earlier games)')
for nm,dd in(('main line',main),('all lines incl. alternates',D)):
    for s in['ALL','rec','rec_yds','rush_yds','pass_yds','td']:
        d=dd if s=='ALL' else dd[dd.st==s]
        if len(d)>150:
            w,a,b=fit(d,['dh','d5']);w1,a1,b1=fit(d,['dh']);print(f'  {nm:27s}{s:9s} n {len(d):6d} season {w1[0]:+.2f} [{a1[0]:+.2f},{b1[0]:+.2f}] | with last 5: season {w[0]:+.2f} last5 {w[1]:+.2f} [{a[1]:+.2f},{b[1]:+.2f}]')
print('\n2. betting on the record: best of the two books, over or under, one bet per player and stat')
Z=[]
for side in('over','under'):
    d=D[D.u.notna()] if side=='under' else D;p=d.o if side=='over' else d.u;h=d.h if side=='over' else d.n-d.h;Z.append(d.assign(side=side,price=p,rate=h/d.n,k=h,win=d.y if side=='over' else ~d.y,imp=1/p))
Z=pd.concat(Z);Z['pnl']=np.where(Z.win,Z.price-1,-1.)
for mn,rt,lowp,hi in[(8,.8,1.5,9),(8,.8,1.67,9),(8,.85,1.4,9),(8,.85,1.5,9),(8,.85,1.67,9),(8,.9,1.33,9),(8,.9,1.5,9),(8,.75,1.8,9),(5,.8,1.67,9),(8,.85,1.25,1.5),(8,.85,1.1,1.25)]:
    for sd in('both','over','under'):
        x=Z[(Z.n>=mn)&(Z.rate>=rt)&(Z.price>=lowp)&(Z.price<hi)];x=x if sd=='both' else x[x.side==sd];x=x.sort_values('price',ascending=False).drop_duplicates(['game','pl','st'])
        if len(x)>=25:
            m,a,b=boot(x.pnl.values,x.game.values);print(f'  hit {rt:.0%}+ of {mn}+ games, price {lowp}-{hi} {sd:5s} bets {len(x):4d} past rate {x.rate.mean():.0%} price implies {x.imp.mean():.0%} actually hit {x.win.mean():.0%} ROI {100*m:+.1f}% [{100*a:+.1f},{100*b:+.1f}]')
print('\n   for comparison, every bet blind:',f'{100*Z.drop_duplicates(["game","pl","st","side"]).pnl.mean():+.1f}%')
print('\n3. edge size: hit rate minus price')
Z['gap']=Z.rate-Z.imp
for a,b in((.05,.1),(.1,.15),(.15,.2),(.2,.3),(.3,.6)):
    x=Z[(Z.n>=8)&Z.gap.between(a,b)&(Z.imp.between(.3,.8))].sort_values('gap',ascending=False).drop_duplicates(['game','pl','st']);m,l,u=boot(x.pnl.values,x.game.values);print(f'  gap {a:.0%}-{b:.0%} bets {len(x)} rate {x.rate.mean():.0%} implied {x.imp.mean():.0%} hit {x.win.mean():.0%} ROI {100*m:+.1f}% [{100*l:+.1f},{100*u:+.1f}]')
print('\n4. do the books already price weather? effect on overs beyond the price (log-odds)')
T=Q[Q.fair.between(.12,.88)].copy();T=T.assign(c=abs(T.fair-.5)).sort_values('c').drop_duplicates(['game','pl','st']);T['wet']=((T.rain>=.1)&(T.snow<.1)).astype(float);T['drz']=((T.rain>=.02)&(T.rain<.1)).astype(float);T['w10']=T.wind.between(10,15).astype(float);T['w15']=(T.wind>=15).astype(float)
print('  games: wet',T[T.wet>0].game.nunique(),'wind 10-15',T[T.w10>0].game.nunique(),'wind 15+',T[T.w15>0].game.nunique())
for s in(['pass_yds'],['rec','rec_yds'],['rush_yds'],['td']):
    d=T[T.st.isin(s)]
    if len(d)>80:
        w,a,b=fit(d,['wet','drz','w10','w15']);print('  ',s,len(d),' '.join(f'{c} {w[i]:+.2f} [{a[i]:+.2f},{b[i]:+.2f}]' for i,c in enumerate(['rain .1+','drizzle','wind 10-15','wind 15+'])))
