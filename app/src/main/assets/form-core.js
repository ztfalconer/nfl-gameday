/* Bets for the sports the NFL model doesn't cover (used by the tournament bet pages). No model here: a player's chance is how often he has hit the number this season,
   but it only nudges what the two books' own odds say. A team's is the books' odds with a little of ESPN's win probability. Pure functions, tested in tests/form.test.js. */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make(require('./preview-core.js'),require('./picks-core.js'));else root.Form=make(root.Preview,root.Picks)})(this,function(P,K){
/* how far the chance moves from the books' odds toward his hit rate. Football is set from this season's real college prices (research/results/picks_blend.md): touchdowns and
   catches repeat, receiving yards a little, passing and rushing yards not reliably. The rest, basketball included, is untested and stays small. */
const PULL={td:.3,rec:.2,recy:.12,rush:.05,pass:.05}, REST=.12, MIN=6, EDGE=1.01;   // MIN: fewest games worth using. EDGE: how far the chance must beat the price
const LEAN={rush:.025};   // college rushing overs hit about 5 points less often than their price said; half of that comes off
const WORD={pass:'passing yards',ptd:'passing TDs',cmp:'completions',att:'pass attempts',pr:'pass + rush yards',rush:'rushing yards',car:'carries',recy:'receiving yards',rr:'rush + rec yards',rec:'catches',pts:'points',reb:'rebounds',ast:'assists',thr:'threes',pra:'pts + reb + ast',ptr:'pts + reb',pta:'pts + ast',rta:'reb + ast',sog:'shots on goal',blk:'blocked shots',sav:'saves',td:'Anytime touchdown',gl:'Anytime goal'};
const imp=K.need, OUT=/^Out|Doubtful|Reserve|Suspen/;
/* which team he plays for, from the season's logs */
function side(f,e,name){const k=P.person(name),i=P.initial(name),N=s=>Object.values(f.logs?.[s[0]]||{}).flatMap(g=>Object.keys(g.p||{})),S=[e.a,e.h];
  let T=S.filter(s=>f.num?.[s[0]]?.m?.[k]!=null||N(s).some(n=>P.person(n)===k));if(T.length!==1)T=S.filter(s=>N(s).some(n=>P.initial(n)===i));return T.length===1?T[0]:null}
/* every priced number for every player in a game */
function legs(id,f){const e=f?.ev?.[id],out=[],who={};if(!e)return out;const inj={};for(const s of ['a','h'])for(const i of f.inj?.[e[s][0]]||[])inj[P.person(i.n)]=i.st;
  for(const x of f.props?.[id]?.list||[]){if(!WORD[x.m])continue;const k=P.person(x.p),yes=x.m==='td'||x.m==='gl';if(OUT.test(inj[k]||''))continue;
    const s=k in who?who[k]:who[k]=side(f,e,x.p);if(!s)continue;const L=Object.values(f.logs?.[s[0]]||{});let V=P.games(x.m,x.p,L);if(!V.length){const alt=L.flatMap(g=>Object.keys(g.p||{})).find(n=>P.initial(n)===P.initial(x.p));if(alt)V=P.games(x.m,alt,L)}if(V.length<MIN)continue;
    const bets={},put=(key,b,price)=>{if(price!=null)(bets[key]=bets[key]||{})[b]=price};
    for(const b of ['dk','fd']){const q=x[b],R=x.L?.[b]||[];if(yes){put('yes',b,q?.[1]);continue}for(let j=0;j<R.length;j+=2)put('o'+R[j],b,R[j+1]);if(q&&q[0]!=null){put('o'+(Math.floor(q[0])+1),b,q[1]);if(q[2]!=null&&q[0]%1)put('u'+q[0],b,q[2])}}
    // the books' own view with their cut taken out: both sides when they're posted, else a one-sided price trimmed by 6%
    const fairOf=key=>{const T=[];for(const b of ['dk','fd']){const v=bets[key]?.[b];if(v==null)continue;const q=x[b],n=key==='yes'?null:key[0]==='o'?+key.slice(1)-.5:+key.slice(1),two=q&&q[0]===n&&q[1]!=null&&q[2]!=null;T.push(two?imp(v)/(imp(q[1])+imp(q[2])):imp(v)*.94)}return T.reduce((a,b)=>a+b,0)/T.length};
    for(const key in bets){const px=bets[key],n=+key.slice(1),ok=v=>key==='yes'?v>0:key[0]==='o'?v>=n:v<n,H=V.map(g=>ok(g.v)),hit=H.filter(Boolean).length,L5=H.slice(-5),mk=fairOf(key),m=mk+(PULL[x.m]??REST)*Math.min(1,H.length/12)*(hit/H.length-mk)-(key[0]==='o'?LEAN[x.m]||0:0),bk=['dk','fd'].filter(b=>px[b]!=null).sort((a,b)=>K.dec(px[b])-K.dec(px[a]))[0];
      out.push({gid:id,t:'prop',d:e.d,p:K.clean(x.p),team:s[1],tid:s[0],a:e.a[1],h:e.h[1],an:e.a[2],hn:e.h[2],stat:x.m,key,bet:key==='yes'?WORD[x.m]:key[0]==='o'?`${n}+ ${WORD[x.m]}`:`Under ${n} ${WORD[x.m]}`,sk:`${P.person(x.p)}|${x.m}${key==='yes'?'':'|'+(key[0]==='o'?n:'u'+n)}`,
        m,px,bk,need:imp(px[bk]),hist:{hit,n:H.length,hit5:L5.filter(Boolean).length,n5:L5.length},on:Object.fromEntries(V.map((g,i)=>[g.d,H[i]])),st:/Questionable|Game-time|Day-To/.test(inj[P.person(x.p)]||'')?inj[P.person(x.p)]:'',thin:false,big:m-imp(px[bk])>.15})}}
  return out}
const good=(x,min=.5)=>!x.big&&!x.st&&x.m>=min&&x.m/x.need>=EDGE;
const top=(L,n)=>{const s=new Set();return [...L].sort((a,b)=>b.m/b.need-a.m/a.need).filter(x=>{const k=x.gid+x.p;if(s.has(k))return false;s.add(k);return true}).slice(0,n)};
/* best single bets across the tournament, one per player */
const singles=(ids,f,n=9)=>top(ids.flatMap(g=>legs(g,f)).filter(x=>good(x,x.key==='yes'?.35:.5)),n);
/* one player from each of n different games */
const players=(ids,f)=>{const A=ids.flatMap(g=>legs(g,f)).filter(x=>good(x,.55));return [2,3,4].map(n=>K.best(A,n,.55)).filter(s=>s&&s.ok).map(s=>({...s,title:`${s.legs.length} legs`}))};
/* players on one team tend to rise and fall together, so a set from the same team is nudged by how often they hit in the same games */
function joint(L){let p=1;for(const t of new Set(L.map(x=>x.team))){const S=L.filter(x=>x.team===t),q=S.reduce((a,x)=>a*x.m,1);if(S.length<2){p*=q;continue}
    const D=Object.keys(S[0].on).filter(d=>S.every(x=>d in x.on)),raw=S.reduce((a,x)=>a*Math.max(.05,D.filter(d=>x.on[d]).length/(D.length||1)),1),all=D.filter(d=>S.every(x=>x.on[d])).length;p*=q*Math.min(1.15,Math.max(.85,D.length?(all+15*raw)/(D.length+15)/raw:1))}
  return Math.min(p,...L.map(x=>x.m))}
function same(id,f){const L=top(legs(id,f).filter(x=>good(x,.55)),10),out=[];for(const n of [2,3,4]){let b=null;const go=(i,c)=>{if(c.length===n){const s=K.slip(c,joint(c));if(s.bk&&s.p/s.need>=K.EDGE&&(!b||s.p/s.need>b.p/b.need))b=s;return}for(let k=i;k<L.length;k++)go(k+1,[...c,L[k]])};go(0,[]);if(b)out.push({...b,title:['Two legs','Three legs','Four legs'][n-2],take:K.am(1/b.p),same:true})}return out}
/* spreads and moneylines: the books' odds with their cut out, a quarter of the way to ESPN's number. esp = {id: home win chance}. sd = how far final margins spread */
const cdf=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const inv=p=>{let a=-6,b=6;for(let i=0;i<50;i++){const m=(a+b)/2;cdf(m)<p?a=m:b=m}return a};
function teamLegs(id,f,esp,sd){const e=f?.ev?.[id],G=f?.games?.[id],B={dk:G?.draftkings,fd:G?.fanduel},w=esp?.[id];if(!e||w==null)return [];
  const M=Object.values(B).filter(b=>b?.ml?.a!=null&&b.ml.h!=null).map(b=>imp(b.ml.h)/(imp(b.ml.h)+imp(b.ml.a)));if(!M.length)return [];const h=.75*M.reduce((a,b)=>a+b,0)/M.length+.25*w,S=Object.values(B).map(b=>b?.sp?.h?.[0]).filter(v=>v!=null),mar=!sd?0:S.length?.75*-(S.reduce((a,b)=>a+b,0)/S.length)+.25*inv(w)*sd:inv(h)*sd,out=[],base={gid:id,d:e.d,a:e.a[1],h:e.h[1],an:e.a[2],hn:e.h[2],thin:false,big:false,st:''};
  for(const s of ['a','h']){const px={};for(const b in B)if(B[b]?.ml?.[s]!=null)px[b]=B[b].ml[s];out.push({...base,t:'ML',team:e[s][1],px,m:s==='h'?h:1-h});
    if(!sd)continue;   // hockey's spread is always 1.5, which says nothing about the margin: winners only
    const N={};for(const b in B)for(const q of [B[b]?.sp?.[s],B[b]?.alt?.sp?.[s]])if(q?.[0]!=null&&q[1]!=null)(N[q[0]]=N[q[0]]||{})[b]=q[1];
    for(const n in N)out.push({...base,t:'SPR',team:e[s][1],line:+n,px:N[n],m:cdf(((s==='h'?mar:-mar)+ +n)/sd)})}
  return out.filter(x=>Object.keys(x.px).length).map(x=>{const bk=Object.keys(x.px).sort((a,b)=>K.dec(x.px[b])-K.dec(x.px[a]))[0];return {...x,bk,need:imp(x.px[bk])}})}
const teams=(ids,f,esp,sd)=>{const A=ids.flatMap(g=>teamLegs(g,f,esp,sd)).filter(x=>x.m>.3&&x.m/x.need>1.005);return [['Spreads','SPR'],['To win','ML'],['Any side',null]].map(([title,t])=>{const L=A.filter(x=>!t||x.t===t),s=K.best(L,3,.3)||K.best(L,2,.3);return s&&s.ok?{...s,title}:null}).filter(Boolean).filter((s,i,S)=>S.findIndex(q=>q.legs.map(l=>l.gid+l.t+l.team+l.line).join()===s.legs.map(l=>l.gid+l.t+l.team+l.line).join())===i)};
return {legs,singles,players,same,teams,teamLegs,joint,good,WORD,PULL};
});
