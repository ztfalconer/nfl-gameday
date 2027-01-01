/* Suggested bets and parlays: the NFL model's own picks (never changed here) matched to what DraftKings and FanDuel charge for them.
   A bet is suggested only when the model's chance beats what the price needs to break even. Used by the pages and by tools/extras.js. */
(function(root,make){if(typeof module!=='undefined'&&module.exports)module.exports=make(require('./preview-core.js'),require('./core.js'));else root.Picks=make(root.Preview,root.Core)})(typeof window!=='undefined'?window:globalThis,function(P,Core){
const BK=['dk','fd'],LONG={dk:'draftkings',fd:'fanduel'},NAME={dk:'DraftKings',fd:'FanDuel'};
const need=a=>a>0?100/(a+100):-a/(-a+100), dec=a=>1+(a>0?a/100:100/-a), am=d=>d>=2?Math.round((d-1)*100):-Math.round(100/(d-1));
const MK={'rec.rec':'rec','rec.yds':'recy','pass.yds':'pass','rush.yds':'rush',td:'td'},UNIT={'rec.rec':['catch','catches'],'rec.yds':['receiving yard','receiving yards'],'pass.yds':['passing yard','passing yards'],'rush.yds':['rushing yard','rushing yards']};
const clean=n=>String(n||'').replace(/ (Jr\.?|Sr\.?|II|III|IV|V)$/,'');
const GAP=.15,THIN=6;   // a bigger gap than this usually means the books know something; fewer games than this is thin
const nameOf=l=>l.pfull||l.player||l.p?.length&&l.p||String(l.label||'').replace(/ anytime TD$| \d+\+ .*$| (over|under) [\d.]+ .*$/,'');
/* the same bet at each book: over 4.5 is 5 or more */
function prices(l,list){const r=l.rule||{},m=MK[r.stat];if(!m)return {};const k=P.person(nameOf(l)),i=P.initial(nameOf(l)),L=(list||[]).filter(x=>x.m===m);
  let x=L.find(q=>P.person(q.p)===k);if(!x){const c=L.filter(q=>P.initial(q.p)===i);x=c.length===1?c[0]:null}if(!x)return {};
  const o={},n=r.kind==='over'?Math.floor(r.line)+1:r.line;
  for(const b of BK){const q=x[b];if(m==='td'){if(q?.[1]!=null)o[b]=q[1];continue}
    if(r.kind==='under'){if(q&&q[0]===r.line&&q[2]!=null)o[b]=q[2];continue}
    const A=x.L?.[b]||[];for(let j=0;j<A.length;j+=2)if(A[j]===n)o[b]=A[j+1];
    if(q&&q[0]!=null&&q[1]!=null&&(x[b+'n']?q[0]===n:Math.floor(q[0])+1===n))o[b]=q[1]}
  return o}
/* the bet's key in links.json */
const slipKey=l=>{if(l.sk)return l.sk;const r=l.rule;if(l.t==='ML')return 'ml|'+(l.team===l.h?'h':'a');if(l.t==='SPR')return `sp|${l.team===l.h?'h':'a'}|${l.line}`;if(l.t==='TOT')return `tot|${l.side==='over'?'o':'u'}|${l.line}`;const m=MK[r?.stat];if(!m)return null;const n=P.person(nameOf(l)||l.p);return m==='td'?n+'|td':r.kind==='under'?`${n}|${m}|u${r.line}`:`${n}|${m}|${r.kind==='over'?Math.floor(r.line)+1:r.line}`};
/* a link that opens the book with every leg on the slip, or null when a leg has no id */
function link(L,b,K){const I=L.map(x=>K?.g?.[x.gid]?.[b]?.[slipKey(x)]);if(!I.length||I.some(v=>!v))return null;
  if(b==='dk')return 'https://sportsbook.draftkings.com/?outcomes='+I.map(encodeURIComponent).join('+');
  const q=I.map(v=>v.split(':'));return 'https://sportsbook.fanduel.com/addToBetslip?'+(q.length===1?`marketId=${q[0][0]}&selectionId=${q[0][1]}`:q.map(([m,s],i)=>`marketId[${i}]=${m}&selectionId[${i}]=${s}`).join('&'))}
const what=l=>{const r=l.rule;if(r.stat==='td')return 'Anytime touchdown';const n=r.kind==='over'?Math.floor(r.line)+1:r.line,u=UNIT[r.stat];return r.kind==='under'?`Under ${r.line} ${u[1]}`:`${n}+ ${u[n===1?0:1]}`};
const OUT=/^Out|Doubtful|Reserve|Suspen/;
/* What a bet is worth, for picking and parlays only: the model itself is never changed. Start from the books' own odds with their cut taken out, then move toward the model
   and toward his season record by as much as each one earned against real prices in 2026 weeks 3-16 (research/results/season_test.txt and picks_blend.md). Zero = it added nothing. */
const TRUST={'rec.rec':.15,'rec.yds':.2,td:.1},RECORD={'rec.yds':.2};
/* weather, from every outdoor game since 2021 against each player's own average: [passing yards, receiving yards, catches, rushing yards]. Domes are never touched */
const DOME=/^(NO|ATL|DET|MIN|LV|ARI|DAL|HOU|IND|LAR|LAC)$/,SPREAD={'pass.yds':.27,'rec.yds':.65,'rec.rec':.5,'rush.yds':.6},WI={'pass.yds':0,'rec.yds':1,'rec.rec':2,'rush.yds':3};
function weather(w,home){if(!w||DOME.test(home||''))return null;const L=[];let bad=false,why='';const add=(e,n,b)=>{L.push(e);if(b)bad=true;if(!why)why=n};
  if(w.snow>=.1)add([-.1,-.1,-.1,.2],'snow',true);if(w.wind>=20)add([-.15,-.2,-.15,0],'strong wind',true);if(w.rain>=.25)add([-.17,-.19,-.15,0],'heavy rain',true);
  if(w.q?.[0]?.t<20)add([-.1,-.1,-.06,0],'extreme cold');if(w.wind>=10&&w.wind<20)add([-.07,-.08,-.05,0],'wind');if(w.rain>=.1&&w.rain<.25)add([-.06,-.09,-.05,0],'rain');if(w.rain>=.02&&w.rain<.1)add([-.04,-.05,-.04,0],'light rain');
  if(!L.length)return null;return {e:[0,1,2].map(i=>Math.min(...L.map(x=>x[i]))).concat(Math.max(...L.map(x=>x[3]))),bad,why}}
/* who moved up because a teammate is out: the top receiver (6+ targets a game) or the lead back (9+ carries), judged on the last 8 games and only if he was playing until lately.
   Roles do grow (next receivers about +13% targets, the next back about +75% carries, 2021-26), but the books charge for more than that: in 2026 weeks 3-16 overs on teammates of a
   missing top receiver hit 39% against a price of 50% (269 bets, 35 games). Few games, so only half of that is used. The backs' prices were about right, so those are only labeled */
const MATE=.2;
function missing(season,file,gid){const e=file?.ev?.[gid],o={};if(!e)return o;for(const s of [e.a,e.h]){const G=[...(season?.teams?.[s[1]]?.games||[])].sort((a,b)=>new Date(a.date)-new Date(b.date)).slice(-8),by={};if(G.length<3)continue;
    G.forEach((g,i)=>{for(const p of Object.values(g.players||{})){const k=P.person(p.full||p.name),x=by[k]=by[k]||{n:p.full||p.name,t:0,c:0,a:0,g:0,late:0};x.t+=p.rec?.tgt||0;x.c+=p.rush?.car||0;x.a+=p.pass?.a||0;x.g++;if(i>=G.length-3)x.late++}});
    const out=new Set((file.inj?.[s[0]]||[]).filter(i=>/^Out|Doubtful|Reserve|Suspen/.test(i.st)).map(i=>P.person(i.n))),R=Object.entries(by).filter(([,x])=>x.g>=3&&x.late>=2),top=f=>R.slice().sort((a,b)=>f(b[1])/b[1].g-f(a[1])/a[1].g),
      w=top(x=>x.t).slice(0,2).find(([k,x])=>out.has(k)&&x.t/x.g>=6),b=top(x=>x.a?0:x.c)[0];o[s[1]]={wr:w?.[1].n||null,rb:b&&out.has(b[0])&&b[1].c/b[1].g>=9?b[1].n:null}}
  return o}
const cdf=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p},inv=p=>{let a=-6,b=6;for(let i=0;i<45;i++){const m=(a+b)/2;cdf(m)<p?a=m:b=m}return a};
const lo=p=>{const q=Math.min(.98,Math.max(.02,p));return Math.log(q/(1-q))},sig=x=>1/(1+Math.exp(-x));
/* the books' chance: both sides where posted, else the one price trimmed by 6% */
function market(l,list,px){const r=l.rule,m=MK[r.stat],k=P.person(nameOf(l)),x=(list||[]).find(q=>q.m===m&&(P.person(q.p)===k||P.initial(q.p)===P.initial(nameOf(l)))),n=r.kind==='over'?Math.floor(r.line)+1:r.line,V=[];
  for(const b of BK){if(px[b]==null)continue;const q=x?.[b],two=m!=='td'&&q&&q[1]!=null&&q[2]!=null&&!x[b+'n']&&(r.kind==='under'?q[0]===r.line:Math.floor(q[0])+1===n);V.push(two?need(px[b])/(need(q[1])+need(q[2])):need(px[b])*.94)}
  return V.length?V.reduce((a,b)=>a+b,0)/V.length:null}
function worth(l,mk,w){const s=l.rule.stat,under=l.rule.kind==='under';let m=l.p;const i=WI[s];if(w&&i!=null&&w.e[i]){const z=w.e[i]/SPREAD[s];m=cdf(inv(m)+(under?-z:z))}
  if(mk==null)return m;const h=l.hist,rate=h?.n>=5?(h.hit+4*mk)/(h.n+4):mk;return sig(lo(mk)+(TRUST[s]||0)*(lo(m)-lo(mk))+(RECORD[s]||0)*(lo(rate)-lo(mk)))}
/* every player bet the model has for a game, with prices. st = his injury tag, if any */
function legs(gid,season,file){const e=file?.ev?.[gid],list=file?.props?.[gid]?.list,inj={},gone=missing(season,file,gid);if(!e)return [];
  for(const s of ['a','h'])for(const i of file.inj?.[e[s][0]]||[])inj[P.person(i.n)]=i.st;
  return (season?.pregame?.[gid]||[]).map((l,i)=>{if(!l.rule||!MK[l.rule.stat])return null;const n=nameOf(l),px=prices(l,list),bk=BK.filter(b=>px[b]!=null).sort((x,y)=>dec(px[y])-dec(px[x]))[0]||null,st=inj[P.person(n)]||'';
    if(OUT.test(st))return null;const h=l.hist||null,w=weather(file.wx?.[gid],e.h[1]),s0=l.rule.stat,mate=/^rec|^td/.test(s0)&&gone[l.team]?.wr||'',back=s0==='rush.yds'&&gone[l.team]?.rb||'',v0=worth(l,market(l,list,px),w),v=mate?sig(lo(v0)+(l.rule.kind==='under'?MATE:-MATE)):v0;
    if(w?.bad&&l.rule.kind!=='under'&&/^(pass|rec)\./.test(l.rule.stat))return null;   // no passing or receiving overs in snow, heavy rain or strong wind
    return {i,gid,t:'prop',d:e.d,p:clean(n),team:l.team,a:e.a[1],h:e.h[1],stat:l.rule.stat,rule:l.rule,bet:what(l),m:v,raw:l.p,wx:w?.why||'',mate,back,px,bk,need:bk?need(px[bk]):null,hist:h,st:/Questionable|Game-time|Day-To/.test(st)?st:'',thin:!!(h&&h.n<THIN),big:bk?l.p-need(px[bk])>GAP:false}}).filter(Boolean)}
const fair=x=>x.bk&&x.m>x.need, edge=x=>x.m-x.need;
/* one game's page: worth a look, likely but overpriced, not priced yet */
function game(gid,season,file){const L=legs(gid,season,file),seen=new Set(),one=x=>{if(seen.has(x.p))return false;seen.add(x.p);return true};
  const ok=L.filter(x=>fair(x)&&!x.thin&&!x.big).sort((x,y)=>(x.thin||x.big)-(y.thin||y.big)||edge(y)-edge(x)).filter(one);
  return {good:ok,high:L.filter(x=>x.bk&&!fair(x)).sort((x,y)=>edge(y)-edge(x)),none:L.filter(x=>!x.bk).sort((x,y)=>y.m-x.m)}}
/* the same legs at one book: decimal price, or null if it doesn't offer them all */
const at=(L,b)=>L.every(x=>x.px[b]!=null)?L.reduce((a,x)=>a*dec(x.px[b]),1):null;
const chance=L=>L.reduce((a,x)=>a*x.m,1);
function slip(L,p=chance(L)){const T=Object.fromEntries(BK.map(b=>[b,at(L,b)])),bk=BK.filter(b=>T[b]).sort((x,y)=>T[y]-T[x])[0]||null;return {legs:L,p,T,bk,o:bk==='dk'?'fd':'dk',need:bk?1/T[bk]:null,ok:!!bk&&p>1/T[bk]}}
/* different games: the best-priced bet from each game at one book, then the best n of those */
function across(all,n,b,min=0){const by={};for(const x of all){if(x.px[b]==null||x.thin||x.big||x.st)continue;const r=x.m/need(x.px[b]);if(r<=1||x.m<min)continue;if(!by[x.gid]||r>by[x.gid].r)by[x.gid]={r,x}}
  const L=Object.values(by).sort((p,q)=>q.r-p.r).slice(0,n).map(v=>v.x);return L.length===n?L.sort((x,y)=>new Date(x.d)-new Date(y.d)):null}
function best(all,n,min){return BK.map(b=>across(all,n,b,min)).filter(Boolean).map(L=>slip(L)).sort((x,y)=>y.p/y.need-x.p/x.need)[0]||null}
const upcoming=(file,now=Date.now())=>Object.entries(file?.ev||{}).filter(([,e])=>new Date(e.d)>now&&new Date(e.d)-now<6.5*864e5).sort((x,y)=>new Date(x[1].d)-new Date(y[1].d)).map(([k])=>k);
const players=(season,file,now)=>{const all=upcoming(file,now).flatMap(g=>legs(g,season,file));return [2,3,5].map(n=>best(all,n,.55)).filter(Boolean)};
/* team bets: the model's side blended with the books' own odds, as everywhere else in the app */
function teamLegs(gid,season,file,S,lg){const e=file.ev[gid],G=file.games?.[gid],A=S[e.a[1]],H=S[e.h[1]];if(!G||!A?.G||!H?.G)return [];
  const pj=season?.slate?.find(g=>g.id===gid)?.proj||Core.project(A,H,lg),by={};
  for(const b of BK){const q=G[LONG[b]];if(!q)continue;
    for(const l of Core.gameLegs({id:gid,home:e.h[1],away:e.a[1],proj:pj,odds:{homeLine:q.sp.h[0],homeSpreadPx:q.sp.h[1],awaySpreadPx:q.sp.a[1],ou:q.tot.o[0],overPx:q.tot.o[1],underPx:q.tot.u[1],mlHome:q.ml.h,mlAway:q.ml.a}},A,H,lg,[])){
      if(!['ML','SPR','TOT'].includes(l.type)||l.price==null)continue;const k=l.label;
      const x=by[k]=by[k]||{gid,t:l.type,d:e.d,team:l.team||null,a:e.a[1],h:e.h[1],an:e.a[2],hn:e.h[2],line:l.type==='SPR'?(l.team===e.h[1]?q.sp.h[0]:q.sp.a[0]):l.type==='TOT'?q.tot.o[0]:null,side:l.rule.kind,m:0,n:0,px:{}};x.px[b]=l.price;x.m+=l.p;x.n++}}
  return Object.values(by).map(x=>({...x,m:x.m/x.n}))}
const nick=(x)=>x.team===x.h?x.hn:x.an;
const teamBet=x=>x.t==='ML'?`${nick(x)} to win`:x.t==='SPR'?`${nick(x)} ${x.line>0?'+':''}${x.line}`:`${x.side==='over'?'Over':'Under'} ${x.line}`;
function teams(season,file,now){const S=Object.fromEntries(Object.entries(season?.teams||{}).map(([k,t])=>[k,Core.season(t.games)])),lg=Core.league(S);if(!lg)return [];const all=upcoming(file,now).flatMap(g=>teamLegs(g,season,file,S,lg));
  return [['Spreads','SPR',3],['Totals','TOT',3],['To win','ML',2]].map(([title,t,n])=>{const L=all.filter(x=>x.t===t&&(t!=='ML'||BK.some(b=>x.px[b]!=null&&x.px[b]<=250)));const s=best(L,n)||n>2&&best(L,2);return s&&{...s,title}}).filter(Boolean)}
/* same game: chances come from the model's simulated games (joint.json), where legs that go together move together */
const jkey=(L,k)=>L.map(x=>k.indexOf(slipKey(x))).sort((a,b)=>a-b).join(',');   // legs are matched by the bet itself, so a refreshed model file still lines up
/* only sets worth betting come back: the chance has to beat the legs' prices by EDGE, because the book's own same-game price usually pays a little less than the legs multiplied */
const EDGE=1.05,val=s=>s.p/s.need;
/* how strongly the simulated games tie these legs together (0 = not at all, 1 = as much as possible), applied to the blended chances */
const tied=(L,j,R=L.map(x=>x.raw))=>{const pr=A=>A.reduce((a,x)=>a*x,1),M=L.map(x=>x.m),r=Math.max(0,Math.min(.6,(j-pr(R))/(Math.min(...R)-pr(R)||1)));return pr(M)+r*(Math.min(...M)-pr(M))};
function same(gid,season,file,J,only=()=>true){const g=J?.g?.[gid];if(!g?.k)return [];const L=legs(gid,season,file).filter(x=>!x.st&&!x.thin&&!x.big&&only(x)&&g.k.includes(slipKey(x))),out=[],used=new Set();
  const sets=n=>{const r=[],go=(i,c)=>{if(c.length===n){const p=g.j[jkey(c,g.k)];if(p!=null&&p/g.n>=.08){const s=slip(c,tied(c,p/g.n,c.map(x=>{const v=g.m?.[g.k.indexOf(slipKey(x))];return v?v/g.n:x.raw})));if(s.bk&&val(s)>=EDGE)r.push(s)}return}for(let k=i;k<L.length;k++)if(!c.some(x=>x.p===L[k].p))go(k+1,[...c,L[k]])};go(0,[]);return r.sort((x,y)=>val(y)-val(x))};
  const S=[sets(2),sets(3),sets(4)],add=(s,title)=>{const k=s&&jkey(s.legs,g.k);if(!s||used.has(k))return;used.add(k);out.push({...s,title,take:am(1/s.p)})};
  S.forEach((A,i)=>add(A[0],['Two legs','Three legs','Four legs'][i]));
  if(out.length<3)add(S.flat().filter(s=>!used.has(jkey(s.legs,g.k))).sort((x,y)=>y.p-x.p)[0],'Most likely');
  if(out.length<3)for(const s of S.flat())if(out.length<3)add(s,'Another good one');
  return out}
/* the next game day's yardage or touchdown parlays. The model's own 3, 5 and 10-leg sets are kept when the price is fair; the rest are built from that day's fairly priced legs */
function daily(set,season,file,J){const G=(season?.daily?.games||[]).map(String),td=set==='td',mine=x=>(x.stat==='td')===td;
  const own=(season?.daily?.[set]||[]).map(D=>{const L=D.legs.map(l=>{const e=file?.ev?.[l.game],px=prices(l,file?.props?.[l.game]?.list),bk=BK.filter(b=>px[b]!=null).sort((x,y)=>dec(px[y])-dec(px[x]))[0];return {gid:l.game,t:'prop',d:e?.d,p:clean(nameOf(l)),team:l.team,a:e?.a?.[1],h:e?.h?.[1],stat:l.rule.stat,rule:l.rule,bet:what(l),m:worth(l,market(l,file?.props?.[l.game]?.list,px),weather(file?.wx?.[l.game],e?.h?.[1])),raw:l.p,hist:l.hist||null,px,bk}}),p=tied(L,D.p);
    return {...slip(L,p),size:D.size,same:D.sameGame,take:am(1/p),title:`${D.size} legs`}}).filter(s=>s.bk&&val(s)>=(s.same?EDGE:1.0001));
  const build=ids=>{const A=ids.flatMap(g=>legs(g,season,file).filter(mine));return [2,3,5,10].map(n=>best(A,n,td?.2:.55)).filter(s=>s&&s.ok).map(s=>({...s,title:`${s.legs.length} legs`}))};
  const up=G.filter(g=>new Date(file?.ev?.[g]?.d)>Date.now()),more=up.length===1?same(up[0],season,file,J,mine).map(s=>({...s,same:true})):build(up);
  if(!own.length&&!more.length)return build(upcoming(file)).slice(0,3).map(s=>({...s,week:true}));   // nothing fair that day: the best of the week
  const key=s=>s.legs.map(x=>x.gid+slipKey(x)).sort().join(),seen=new Set();return [...own,...more].filter(s=>{const k=key(s);if(seen.has(k))return false;seen.add(k);return true}).slice(0,3).sort((x,y)=>x.legs.length-y.legs.length)}
return {missing,tied,weather,worth,market,best,slipKey,link,BK,NAME,LONG,need,dec,am,prices,legs,game,slip,players,teams,teamBet,teamLegs,nick,same,daily,upcoming,jkey,fair,EDGE,clean,nameOf,what,GAP,THIN};
});
