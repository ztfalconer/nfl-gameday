import json,re,unicodedata,collections,numpy as np,pandas as pd
rng=np.random.default_rng(3)
def nn(s): s=unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower();s=re.sub(r"[.'’]",'',s);s=re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',s);return re.sub('[^a-z]','',s)
def flip(s): a=s.split(',');return nn(a[1]+' '+a[0]) if len(a)==2 else nn(s)
names={k:flip(v) for k,v in json.load(open('/tmp/v/cfb.names')).items()};E=json.load(open('/tmp/v/cfb_box.json'))
exec(re.search(r'^CFP=.*$',open('cfb_pull.py').read(),re.M).group(0))
CFP|={'254','87','154','61'}   # Utah, Notre Dame, Wake Forest, Georgia: still to play
H=collections.defaultdict(list)
def val(v,st):
    if st=='td':return (v.get('rtd') or 0)+(v.get('retd') or 0)
    if st=='pass_yds':return v.get(st) if (v.get('pass_yds') is not None) else None
    return v.get(st) or 0
for i,e in E.items():
    for p,v in (e.get('p') or {}).items():H[nn(p)].append((e['date'],str(i),v,e['t'][v['t']][0] if v.get('t') in e['t'] else v.get('t')))
for v in H.values():v.sort(key=lambda x:x[0])
rows=[];miss=0
for g in map(json.loads,open('/tmp/v/cfb.jsonl')):
    e=E[str(g['id'])] if str(g['id']) in E else next((x for x in E.values() if str(x.get('id'))==str(g['id'])),None)
    if not e:continue
    T={str(e['t']['home'][0]),str(e['t']['away'][0])};po=bool(T&{str(x) for x in CFP});rk=min(e['t']['home'][2] or 99,e['t']['away'][2] or 99)
    for bk,sn,pid,st,line,o,u in g['odds']:
        if bk not in('draftkings','fanduel') or not o or line%1==0:continue
        h=H.get(names.get(pid,''));
        if not h:miss+=1;continue
        me=[x for x in h if x[1]==str(g['id'])]
        if not me:continue
        me=me[0];y=val(me[2],st);past=[val(x[2],st) for x in h if x[0]<me[0] and str(x[3])==str(me[3])];past=[v for v in past if v is not None]
        if y is None:continue
        rows.append((str(g['id']),e['date'][:10],names[pid],st,bk,sn,line,o,u,y>line,sum(v>line for v in past),len(past),po and str(me[3]) in {str(x) for x in CFP},po,rk))
Q=pd.DataFrame(rows,columns='game date pl st bk sn line o u y h n poP poG rank'.split());print('rows',len(Q),'games',Q.game.nunique(),'names missed',miss,Q.st.value_counts().to_dict(),'| two-sided',Q.u.notna().groupby(Q.st).mean().round(2).to_dict(),'| playoff-team games',Q[Q.poG].game.nunique())
print('by book',Q.groupby(['bk','sn']).size().to_dict())
Q['two']=Q.u.notna();Q['fair']=np.where(Q.two,(1/Q.o)/(1/Q.o+1/Q.u.fillna(9)),.94/Q.o)
def boot(v,g,B=1500):
    d=pd.DataFrame({'v':np.asarray(v,float),'g':np.asarray(g)}).groupby('g').v.agg(['sum','size']);a,b=d['sum'].values,d['size'].values;i=rng.integers(0,len(a),(B,len(a)));m=a[i].sum(1)/b[i].sum(1);return a.sum()/b.sum(),*np.percentile(m,[2.5,97.5])
def show(t,x,col='pnl'):
    if len(x)<20:print(f'  {t:58s} bets {len(x)} (too few)');return
    m,a,b=boot(x[col],x.game);print(f'  {t:58s} bets {len(x):5d} games {x.game.nunique():4d} price {x.imp.mean():.0%} ours {x.m.mean():.0%} hit {x.win.mean():.0%} ROI {100*m:+6.1f}% [{100*a:+.0f},{100*b:+.0f}]')

print('\n0. which prices are off? fair vs hit by book, stat, one or two sided (5 h before, fair 20-80%)')
b0=Q[(Q.sn=='bet')&Q.fair.between(.2,.8)]
for (bk,st,two),x in b0.groupby(['bk','st','two']):
    if len(x)>80:
        m,l,h=boot(x.y.astype(float)-x.fair,x.game);print(f"  {bk:10s} {st:9s} {'two' if two else 'one'} n {len(x):6d} games {x.game.nunique():4d} fair {x.fair.mean():.0%} hit {x.y.mean():.0%} diff {100*m:+.1f} [{100*l:+.1f},{100*h:+.1f}]")
w=Q[Q.sn=='bet'].pivot_table(index=['game','pl','st','line'],columns='bk',values='fair',aggfunc='first').dropna().reset_index();w['d']=w.fanduel-w.draftkings
print('  same line at both books, FanDuel chance minus DraftKings chance: quantiles by stat');print(w.groupby('st').d.quantile([.05,.25,.5,.75,.95]).unstack().round(2).to_string())
g=w.groupby(['game','pl','st']).d.median();print('  share of player-stats where DraftKings is 10+ points longer than FanDuel:',(g>.1).groupby('st').mean().round(2).to_dict(),'10+ shorter:',(g<-.1).groupby('st').mean().round(2).to_dict())
l=Q[Q.sn=='bet'].sort_values('line').groupby(['bk','st','game','pl']).fair.agg(lambda v:bool((np.diff(v.values)>.03).any())&(len(v)>2));print('  ladders that go the wrong way:',l.groupby(['bk','st']).mean().round(2).to_dict())
bad=set(g[g.abs()>.1].index);Q['bad']=[(a,b,c) in bad for a,b,c in zip(Q.game,Q.pl,Q.st)]
ok=Q[(Q.sn=='bet')&Q.fair.between(.2,.8)]
for (bk,bd),x in ok.groupby(['bk','bad']):m,lo2,h=boot(x.y.astype(float)-x.fair,x.game);print(f'  {bk} flagged={bd} n {len(x)} diff {100*m:+.1f} [{100*lo2:+.1f},{100*h:+.1f}]')
fdkeys=set(map(tuple,Q[Q.bk=='fanduel'][['game','pl','st']].drop_duplicates().values))
wrong=pd.Series([(a,b,c) not in fdkeys for a,b,c in zip(Q.game,Q.pl,Q.st)],index=Q.index)
x=Q[(Q.sn=='bet')&(Q.bk=='draftkings')&Q.fair.between(.2,.8)];print('  DraftKings player-stats FanDuel never posted: n',int(wrong[x.index].sum()),'diff',round(100*(x.y.astype(float)-x.fair)[wrong[x.index]].mean(),1))
import sys
MODE=sys.argv[1] if len(sys.argv)>1 else 'all'
if MODE=='fd':Q=Q[Q.bk=='fanduel']
if MODE=='clean':Q=Q[(Q.bk=='fanduel')|Q.st.isin(['rec','td'])]   # DraftKings passing, rushing and many receiving yards rows are half-game numbers filed as full-game
print('\nMODE',MODE,len(Q))
print('\n1. how honest are the prices with the cut taken out? (5 hours before)')
b=Q[Q.sn=='bet']
for two in(True,False):
    for lo_,hi in((.05,.2),(.2,.35),(.35,.5),(.5,.65),(.65,.8),(.8,.95)):
        x=b[(b.two==two)&b.fair.between(lo_,hi)]
        if len(x)>200:
            m,l,h=boot(x.y.astype(float)-x.fair,x.game);print(f"  {'both sides' if two else 'one side x.94'} {lo_:.0%}-{hi:.0%} n {len(x):6d} fair {x.fair.mean():.1%} hit {x.y.mean():.1%} diff {100*m:+.1f} [{100*l:+.1f},{100*h:+.1f}]")
# one row per game/player/stat/line/side with both books, as the page builds it
def build(sn):
    d=Q[Q.sn==sn].drop_duplicates(['game','pl','st','bk','line']);P=d.pivot_table(index=['game','date','pl','st','line'],columns='bk',values=['o','u','fair'],aggfunc='first');P.columns=[f'{a}_{b[:1]}' for a,b in P.columns]
    M=d.drop_duplicates(['game','pl','st','line']).set_index(['game','date','pl','st','line'])[['y','h','n','poP','poG','rank']];P=P.join(M).reset_index()
    for c in('o_d','o_f','u_d','u_f','fair_d','fair_f'):
        if c not in P:P[c]=np.nan
    mk=P[['fair_d','fair_f']].mean(axis=1);O=[]
    ov=P.assign(side='over',mk=mk,price=P[['o_d','o_f']].max(axis=1),other=P[['o_d','o_f']].min(axis=1),books=P[['o_d','o_f']].notna().sum(axis=1),win=P.y.astype(bool),k=P.h,pd=P.o_d,pf=P.o_f)
    un=P[P[['u_d','u_f']].notna().any(axis=1)];un=un.assign(side='under',mk=1-mk[un.index],price=un[['u_d','u_f']].max(axis=1),other=un[['u_d','u_f']].min(axis=1),books=un[['u_d','u_f']].notna().sum(axis=1),win=~un.y.astype(bool),k=un.n-un.h,pd=un.u_d,pf=un.u_f)
    Z=pd.concat([ov,un],ignore_index=True);Z['imp']=1/Z.price;Z['rate']=np.where(Z.n>0,Z.k/Z.n.clip(lower=1),np.nan);Z['pnl']=np.where(Z.win,Z.price-1,-1.);return Z
Zb,Zc=build('bet'),build('close')
def chance(Z,pull):return Z.mk+pull*np.minimum(1,Z.n/12)*(Z.rate-Z.mk)
print('\n2. how far to move toward his season record (pull). Lower error is better; 0 = books only, page uses .12')
for nm,Z in(('5 h before',Zb),('24 min before',Zc)):
    for st in('ALL','rec','rec_yds','rush_yds','pass_yds','td'):
        x=Z[(Z.side=='over')&(Z.n>=6)&Z.mk.between(.1,.9)];x=x if st=='ALL' else x[x.st==st]
        if len(x)<300:continue
        # least squares slope of (result - price) on (record - price), with games resampled
        a=(np.minimum(1,x.n/12)*(x.rate-x.mk)).values;r=(x.win.astype(float)-x.mk).values;G=pd.DataFrame({'ar':a*r,'aa':a*a,'g':x.game.values}).groupby('g').sum();i=rng.integers(0,len(G),(1500,len(G)));v=G.ar.values[i].sum(1)/G.aa.values[i].sum(1)
        print(f'  {nm:14s}{st:9s} n {len(x):6d} games {x.game.nunique():4d} best pull {G.ar.sum()/G.aa.sum():+.2f} [{np.percentile(v,2.5):+.2f},{np.percentile(v,97.5):+.2f}]')
def rule(Z,pull=.12,edge=1.01,minp=.5,cap=.15):
    x=Z[(Z.n>=6)].copy();x['m']=chance(x,pull);x['ev']=x.m/x.imp;x=x[(x.ev>=edge)&(x.m-x.imp<=cap)&(x.m>=np.where(x.st=='td',.35,minp))]
    return x.sort_values('ev',ascending=False).drop_duplicates(['game','pl'])
print('\n3. the page\'s own best-bet rule: one bet per player, better price of the two books')
for nm,Z in(('5 h before',Zb),('24 min before',Zc)):
    x=rule(Z);show(nm+': all',x);show(nm+': players on playoff teams',x[x.poP]);show(nm+': games with a top 25 team',x[x['rank']<=25])
    for s in('rec','rec_yds','rush_yds','pass_yds','td'):show(nm+': '+s,x[x.st==s])
    show(nm+': overs',x[x.side=='over']);show(nm+': unders',x[x.side=='under']);show(nm+': both books priced it',x[x.books==2]);show(nm+': one book only',x[x.books==1])
    t=x.sort_values('ev',ascending=False).groupby('date').head(9);show(nm+': top 9 a day',t)
    for a,b in((1.01,1.03),(1.03,1.06),(1.06,1.1),(1.1,1.3)):show(f'{nm}: edge {a}-{b}',x[x.ev.between(a,b)])
print('\n4. where the better price comes from: the other book disagrees by this much (no record used)')
for nm,Z in(('5 h before',Zb),('24 min before',Zc)):
    x=Z[(Z.books==2)&Z.imp.between(.3,.8)].copy();x['m']=x.mk;x['gap']=1/x.other-x.imp;x['ev']=x.mk/x.imp
    for a,b in((0,.02),(.02,.05),(.05,.08),(.08,.12),(.12,.3)):
        z=x[(x.gap>=a)&(x.gap<b)].sort_values('gap',ascending=False).drop_duplicates(['game','pl','st']);show(f'{nm}: other book {a:.0%}-{b:.0%} dearer',z)
    for a in(1.0,1.02,1.04,1.06):show(f'{nm}: books-only edge {a}+',x[x.ev>=a].sort_values('ev',ascending=False).drop_duplicates(['game','pl']))
    for s in('draftkings','fanduel'):
        c='pd' if s[0]=='d' else 'pf';z=x[(x.ev>=1.02)&(x[c]==x.price)].sort_values('ev',ascending=False).drop_duplicates(['game','pl']);show(f'{nm}: edge 1.02+, better price at {s}',z)
print('\n5. high record at a decent price (his idea), college')
for r_,p in((.8,1.67),(.85,1.4),(.85,1.67),(.9,1.5)):
    x=Zb[(Zb.n>=6)&(Zb.rate>=r_)&(Zb.price>=p)].copy();x['m']=x.rate;show(f'record {r_:.0%}+, price {p}+',x.sort_values('price',ascending=False).drop_duplicates(['game','pl','st']))
print('\n6. does the pull hold up in both halves of the season? and on playoff teams, and for overs of each stat beyond the price')
cut=sorted(Zb[Zb.n>=6].date.unique());cut=cut[len(cut)//2];print('  split at',cut)
def slope(x):
    a=(np.minimum(1,x.n/12)*(x.rate-x.mk)).values;r=(x.win.astype(float)-x.mk).values;G=pd.DataFrame({'ar':a*r,'aa':a*a,'g':x.game.values}).groupby('g').sum();i=rng.integers(0,len(G),(1000,len(G)));v=G.ar.values[i].sum(1)/G.aa.values[i].sum(1);return f'{G.ar.sum()/G.aa.sum():+.2f} [{np.percentile(v,2.5):+.2f},{np.percentile(v,97.5):+.2f}] games {len(G)}'
B=Zb[(Zb.side=='over')&(Zb.n>=6)&Zb.mk.between(.1,.9)]
for st in('ALL','rec','rec_yds','rush_yds','pass_yds','td'):
    x=B if st=='ALL' else B[B.st==st];print(f'  {st:9s} first half {slope(x[x.date<cut])} | second half {slope(x[x.date>=cut])} | playoff teams {slope(x[x.poP])}')
NEW={'td':.3,'rec':.2,'rec_yds':.12,'rush_yds':.1,'pass_yds':.15}
def rule2(Z,scale=1,edge=1.01,rush=0,minp=.5):
    x=Z[Z.n>=6].copy();x['m']=x.mk+x.st.map(NEW)*scale*np.minimum(1,x.n/12)*(x.rate-x.mk)+np.where(x.st=='rush_yds',np.where(x.side=='over',-rush,rush),0);x['ev']=x.m/x.imp;x=x[(x.ev>=edge)&(x.m-x.imp<=.15)&(x.m>=np.where(x.st=='td',.35,minp))];return x.sort_values('ev',ascending=False).drop_duplicates(['game','pl'])
print('\n6b. rules')
for nm,Z in(('5 h',Zb),('24 min',Zc)):
    show(nm+' current page rule (.12 everywhere)',rule(Z))
    for ed in(1.0,1.01,1.03):
        for ru in(0,.025):x=rule2(Z,1,ed,ru);show(f'{nm} by stat, edge {ed}, rush trim {ru}',x)
    x=rule2(Z,1,1.01,.025);show(nm+' ... playoff teams',x[x.poP]);show(nm+' ... overs',x[x.side=='over']);show(nm+' ... unders',x[x.side=='under'])
    for st in NEW:show(f'{nm} ... {st}',x[x.st==st])
    show(nm+' ... first half',x[x.date<cut]);show(nm+' ... second half',x[x.date>=cut]);show(nm+' ... top 9 a day',x.groupby('date').head(9))
print('\n7. parlays from those picks, FanDuel, one player per game, legs 50%+')
x=rule2(Zb,1,1.0,.025);x=x[x.pf.notna()].copy();x['ev']=x.m*x.pf;x=x[x.ev>=1.0]
for n in(2,3):
    L=[]
    for d,y in x.groupby('date'):
        y=y.sort_values('ev',ascending=False).drop_duplicates('game')
        for k in range(0,min(len(y),8*n)-n+1,n):z=y.iloc[k:k+n];w=bool(z.win.all());dec=float(np.prod(z.pf));L.append((d,w,dec,float(np.prod(z.m)),(dec-1) if w else -1.))
    z=pd.DataFrame(L,columns='game win dec m pnl'.split());z['imp']=1/z.dec;show(f'{n} legs',z)
