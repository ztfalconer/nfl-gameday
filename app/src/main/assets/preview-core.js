/* Upcoming-game preview: turns ESPN's game summary plus our odds file into plain numbers. Pure functions, tested in Node. */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.Preview=make()})(this,function(){
const num=v=>{if(v==null||v==='')return null;v=String(v).replace(/^[ou]/i,'').replace('EVEN','100').replace('PK','0');const n=parseFloat(v);return isNaN(n)?null:n};
const prob=o=>o==null?null:o<0?-o/(-o+100):100/(o+100);
const dec=o=>o<0?1+100/-o:1+o/100;
const fmt=o=>o==null?'':o>0?'+'+o:String(o), pt=o=>o==null?'':o===0?'PK':fmt(o);
/* one book: {sp:{a:[line,price],h:[..]},ml:{a,h},tot:{o:[line,price],u:[..]}} */
function espnBook(pc,when){
  if(!pc)return null;const g=(o,...k)=>k.reduce((x,y)=>x?.[y],o), S=pc.pointSpread, M=pc.moneyline, T=pc.total;
  const b={sp:{a:[num(g(S,'away',when,'line')),num(g(S,'away',when,'odds'))],h:[num(g(S,'home',when,'line')),num(g(S,'home',when,'odds'))]},
    ml:{a:num(g(M,'away',when,'odds')),h:num(g(M,'home',when,'odds'))},tot:{o:[num(g(T,'over',when,'line')),num(g(T,'over',when,'odds'))],u:[num(g(T,'under',when,'line')),num(g(T,'under',when,'odds'))]}};
  if(when==='close'&&b.sp.h[0]==null&&pc.spread!=null){b.sp={a:[-pc.spread,num(pc.awayTeamOdds?.spreadOdds)],h:[+pc.spread,num(pc.homeTeamOdds?.spreadOdds)]}}
  if(when==='close'&&b.tot.o[0]==null&&pc.overUnder!=null)b.tot={o:[+pc.overUnder,num(pc.overOdds)],u:[+pc.overUnder,num(pc.underOdds)]};
  return b.sp.h[0]==null&&b.ml.h==null&&b.tot.o[0]==null?null:b;
}
/* which book is better for the bettor on one side: 0, 1, or -1. Only when it wins outright: better points for a worse price is a trade-off, not a better bet. */
function better(kind,x,y){
  if(!x||!y||x[1]==null||y[1]==null)return -1;
  let p=0;if(kind!=='ml'){if(x[0]==null||y[0]==null)return -1;p=Math.sign(kind==='o'?y[0]-x[0]:x[0]-y[0])}
  const c=Math.sign(dec(x[1])-dec(y[1]));return p*c<0||!p&&!c?-1:p+c>0?0:1;
}
const avg=L=>{L=L.filter(x=>x!=null);return L.length?L.reduce((a,b)=>a+b,0)/L.length:null};
function outlook(books){
  const B=books.filter(Boolean), sp=avg(B.map(b=>b.sp.h[0])), tot=avg(B.map(b=>b.tot.o[0]));
  const ph=avg(B.map(b=>{const a=prob(b.ml.a),h=prob(b.ml.h);return a&&h?h/(a+h):null}));   // the book's cut removed
  return {spread:sp,total:tot,score:sp!=null&&tot!=null?{a:tot/2+sp/2,h:tot/2-sp/2}:null,book:ph==null?null:{a:1-ph,h:ph}};
}
/* season record against the spread and over/under, from finished games: {margin (team minus opponent), points, line (team's spread), total} */
function record(games){const r={w:0,l:0,p:0,o:0,u:0,t:0,n:0};for(const g of games){
  if(g.line!=null){r.n++;const d=g.margin+g.line;d>0?r.w++:d<0?r.l++:r.p++}if(g.total!=null){const d=g.points-g.total;d>0?r.o++:d<0?r.u++:r.t++}}return r}
const rec=(a,b,c)=>a+'-'+b+(c?'-'+c:'');
const norm=s=>String(s||'').toLowerCase().replace(/\(.*?\)/g,'').replace(/\b(st|saint)\b\.?/g,'state').replace(/[^a-z0-9]/g,'');
/* The Odds API game -> our two-book shape, sides matched by team name (neutral-site games can list home and away the other way round).
   With a date, one matching name on the same day is enough: a team only plays once a day, and small schools are spelled differently. */
function findGame(list,away,home,date){
  const same=(x,t)=>norm(x)===norm(t), day=g=>date&&Math.abs(new Date(g.commence_time)-new Date(date))<5*36e5;
  const g=(list||[]).find(g=>same(g.home_team,home)&&same(g.away_team,away)||same(g.home_team,away)&&same(g.away_team,home))||(list||[]).find(g=>day(g)&&[g.home_team,g.away_team].some(n=>same(n,home)||same(n,away)));return g||null;
}
function apiGame(list,away,home,date){
  const same=(x,t)=>norm(x)===norm(t), g=findGame(list,away,home,date);if(!g)return null;
  const flip=same(g.home_team,away)||same(g.away_team,home), A=flip?g.home_team:g.away_team, H=flip?g.away_team:g.home_team;
  const out={};for(const bk of g.bookmakers||[]){const m=k=>bk.markets?.find(x=>x.key===k)?.outcomes||[],f=(k,n)=>m(k).find(o=>o.name===n);
    const s=n=>{const o=f('spreads',n);return o?[o.point,o.price]:[null,null]},t=n=>{const o=m('totals').find(o=>o.name===n);return o?[o.point,o.price]:[null,null]};
    out[bk.key]={sp:{a:s(A),h:s(H)},ml:{a:f('h2h',A)?.price??null,h:f('h2h',H)?.price??null},tot:{o:t('Over'),u:t('Under')},at:bk.last_update}}
  return out;
}
/* player props. Saved price rows -> one entry per player and market: {p, m, dk:[line,over,under], fd:[...]}; touchdowns: [null,price] */
const MK={player_pass_yds:'pass',player_rush_yds:'rush',player_reception_yds:'recy',player_receptions:'rec',player_anytime_td:'td'};
const person=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z]/g,'');
function propList(rows){
  const o={};for(const r of rows){const m=MK[r.mkt],b={DraftKings:'dk',FanDuel:'fd'}[r.book];if(!m||!b||!r.player)continue;
    const k=person(r.player)+'|'+m,x=o[k]=o[k]||{p:r.player,m},v=x[b]=x[b]||[null,null,null];
    if(m==='td'){v[1]=r.price;continue}
    if(v[0]!=null&&v[0]!==r.point){if(r.ts<=(x['t'+b]||''))continue;v[1]=v[2]=null}   // the line moved: keep the newest line's prices together
    v[0]=r.point;v[r.sel==='over'?1:2]=r.price;x['t'+b]=r.ts}
  return Object.values(o).map(({tdk,tfd,...x})=>x)}
/* one player's game in a fixed order, so logs stay small */
const logLine=p=>[p.pass?.yds??null,p.rush?.yds??null,p.rec?.yds??null,p.rec?.rec??null,(p.rush?.td||0)+(p.rec?.td||0),p.pass?.td??null,p.pass?.c??null,p.pass?.a??null,p.pass?.int??null,p.rush?.car??null];
/* one team's props with season averages and how often the player cleared the line. logs = [{d:date, p:{full name:logLine}}, ...] */
const COL={pass:0,rush:1,recy:2,rec:3,td:4,ptd:5,cmp:6,att:7,int:8,car:9}, SUM={pr:[0,1],rr:[1,2]}, FB=[...Object.keys(COL),...Object.keys(SUM)];
/* basketball log line: [points, rebounds, assists, threes] */
const HCOL={pts:0,reb:1,ast:2,thr:3, gl:1,sog:3,blk:4,sav:5}, HSUM={pra:[0,1,2],ptr:[0,1],pta:[0,2],rta:[1,2]}, HB=[...Object.keys(HCOL),...Object.keys(HSUM)];
/* hockey log line, same first slots: [points, goals, assists, shots on goal, blocked shots, saves] */
function iceLog(sum,teamId){const o={},n=v=>parseInt(v,10)||0;
  for(const g of sum?.boxscore?.players?.find(x=>String(x.team?.id)===String(teamId))?.statistics||[]){const K=g.labels||[],at=(a,k)=>K.indexOf(k)<0?0:n(a.stats[K.indexOf(k)]);
    for(const a of g.athletes||[])if(a.stats?.length&&!/^0?0:00$/.test(a.stats[K.indexOf('TOI')]||''))o[a.athlete?.displayName]=g.name==='goalies'?[0,0,0,0,0,at(a,'SV')]:[at(a,'G')+at(a,'A'),at(a,'G'),at(a,'A'),at(a,'S'),at(a,'BS'),0]}
  return o}
function hoopLog(sum,teamId){const t=sum?.boxscore?.players?.find(x=>String(x.team?.id)===String(teamId))?.statistics?.[0];if(!t)return {};
  const K=(t.labels||t.names||[]).map(x=>String(x).toUpperCase()),i=k=>K.indexOf(k),n=v=>parseInt(v,10)||0,o={};
  for(const a of t.athletes||[]){const s=a.stats||[];if(a.didNotPlay||!s.length||i('PTS')<0)continue;o[a.athlete?.displayName]=[n(s[i('PTS')]),n(s[i('REB')]),n(s[i('AST')]),n(s[i('3PT')])]}
  return o}
const EV={td:1,gl:1};   // priced to happen at all: anytime touchdown, anytime goal
/* sportsbooks and ESPN sometimes use different first names (Mitchell / Mitch): same surname and first letter, only if one player fits and he isn't on the other team */
const initial=n=>{const w=String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z ]/g,'').trim().split(/ +/);return w.length>1?w[0][0]+' '+w[w.length-1]:''};
function teamProps(list,logs,other){
  const by={};for(const g of (logs||[]).slice().sort((a,b)=>new Date(a.d)-new Date(b.d)))for(const [n,v] of Object.entries(g.p||{})){const k=person(n);(by[k]=by[k]||{n,L:[]}).L.push(v)}
  const them=new Set((other||[]).flatMap(g=>Object.keys(g.p||{}).map(person))),ini={};for(const [k,b] of Object.entries(by)){const i=initial(b.n);if(i)(ini[i]=ini[i]||[]).push(k)}
  const keyOf=n=>{const k=person(n);if(by[k]||them.has(k))return k;const c=ini[initial(n)];return other&&c?.length===1?c[0]:k};
  const all={};for(const x of list||[]){const o=all[x.m]=all[x.m]||{},k=keyOf(x.p);o[k]=o[k]?{...x,...o[k]}:x}
  const out={};for(const [m,col,sm] of [...FB.map(m=>[m,COL[m],SUM[m]]),...HB.map(m=>[m,HCOL[m],HSUM[m]])]){
    out[m]=Object.entries(all[m]||{}).filter(([k])=>by[k]).map(([k,x])=>{const B=by[k],line=(x.dkn?null:x.dk?.[0])??(x.fdn?null:x.fd?.[0])??x.dk?.[0]??x.fd?.[0]??null,V=B.L.map(v=>sm?sm.reduce((a,i)=>a+(v[i]||0),0):v[col]||0);
      return {...x,p:B.n,line,g:V.length,avg:V.reduce((a,b)=>a+b,0)/V.length,l3:V.slice(-3).reduce((a,b)=>a+b,0)/Math.min(3,V.length),hit:V.filter(v=>EV[m]?v>0:v>line).length,...(EV[m]?{first:all[m+'1']?.[k],two:all[m+'2']?.[k]}:{})}})
      .sort((x,y)=>EV[m]?prob(y.dk?.[1]??y.fd?.[1])-prob(x.dk?.[1]??x.fd?.[1]):y.line-x.line)}
  return out}
/* ESPN shows the finished week until Wednesday: the query for the week after it, or null while this one still has games to play */
function nextWeek(b){const y=b?.season?.year,t=b?.season?.type,w=b?.week?.number;if(!y||!w||(b.events||[]).some(e=>e.status.type.state==='pre'))return null;
  const n=t===2?(w<18?[2,w+1]:[3,1]):t===3?({1:[3,2],2:[3,3],3:[3,5]})[w]:null;return n&&`?seasontype=${n[0]}&week=${n[1]}&dates=${y}`}
/* saved line rows -> {gameId:{draftkings,fanduel}}, latest quote for each side */
function archive(rows){
  const G={},pr={};let at=null;const K={DraftKings:'draftkings',FanDuel:'fanduel'};
  for(const r of rows){if(r.src==='oddsapi'&&MK[r.mkt])(pr[r.gid]=pr[r.gid]||[]).push(r);
    if(r.src!=='oddsapi'||!K[r.book]||!['spread','total','ml'].includes(r.mkt))continue;if(!at||r.ts>at)at=r.ts;
    const g=G[r.gid]=G[r.gid]||{}, b=g[K[r.book]]=g[K[r.book]]||{sp:{a:[null,null],h:[null,null]},ml:{a:null,h:null},tot:{o:[null,null],u:[null,null]}}, s=r.sel==='home'?'h':'a';
    if(r.mkt==='spread')b.sp[s]=[r.point,r.price];else if(r.mkt==='ml')b.ml[s]=r.price;else b.tot[r.sel==='over'?'o':'u']=[r.point,r.price]}
  return {games:G,oddsAt:at,props:Object.fromEntries(Object.entries(pr).map(([k,L])=>[k,{at:L.reduce((a,r)=>r.ts>a?r.ts:a,''),list:propList(L)}]))};
}
/* one player in one market: his value in each game (oldest first) and every number on offer with how often he got there.
   A line of 5.5 is the same bet as 6 or more, so both books' numbers share one ladder. x = an entry from teamProps */
const valOf=(m,v)=>{const s=SUM[m]||HSUM[m];return s?s.reduce((a,i)=>a+(v[i]||0),0):v[COL[m]??HCOL[m]]||0};
function games(m,name,logs){const k=person(name);return (logs||[]).filter(g=>g.d).sort((a,b)=>new Date(a.d)-new Date(b.d)).flatMap(g=>{const e=Object.entries(g.p||{}).find(([n])=>person(n)===k);return e?[{d:g.d,opp:g.opp,v:valOf(m,e[1])}]:[]})}
function ladder(x,V,max=13){const R={},at=n=>R[n]=R[n]||{n};
  for(const s of ['dk','fd']){const L=x.L?.[s]||[];for(let i=0;i<L.length;i+=2)at(L[i])[s]=L[i+1];if(x[s]&&x[s][0]!=null&&x[s][1]!=null){const n=Math.floor(x[s][0])+1,r=at(n);r[s]=x[s][1];if(x[s][2]!=null){r[s+'u']=x[s][2];r.main=1}}}
  let out=Object.values(R).sort((a,b)=>a.n-b.n).map(r=>({...r,hit:V.filter(v=>v>=r.n).length,l5:V.slice(-5).filter(v=>v>=r.n).length}));
  if(out.length>max){const mid=Math.max(0,out.findIndex(r=>r.main)>=0?out.findIndex(r=>r.main):out.map((r,i)=>[Math.abs(prob(r.dk??r.fd)-.5),i]).sort((a,b)=>a[0]-b[0])[0][1]),
    both=out.filter((r,i)=>r.dk!=null&&r.fd!=null||Math.abs(i-mid)<=3);out=(both.length>max?both:out).map((r,i,L)=>[r,Math.abs(L.indexOf(r)-L.findIndex(q=>q.n>=out[mid].n))]).sort((a,b)=>a[1]-b[1]).slice(0,max).map(a=>a[0]).sort((a,b)=>a.n-b.n)}
  return out}
/* both books' lines with the numbers made equal, using one book's alternate price where the main numbers differ: [[dk,fd]] with DraftKings' number, then FanDuel's when that differs */
function same2(d,f){if(!d||!f)return [];const one=(D,F)=>[{...d,sp:D?.sp||d.sp,tot:D?.tot||d.tot},{...f,sp:F?.sp||f.sp,tot:F?.tot||f.tot}],out=[one(null,f.alt)];
  if(d.alt)out.push(one(d.alt,null).map(x=>({...x,ml:{a:null,h:null}})));return out}
/* where the two books pay differently for the very same bet. win = profit on $100. Long shots are left out: under a 12% chance both prices are mostly guesswork */
const win=p=>p>0?p:1e4/-p;
function gaps(file,now=Date.now()){const out=[];
  for(const [id,e] of Object.entries(file?.ev||{})){const G=file.games?.[id],pr=file.props?.[id];if(!(new Date(e.d)>now))continue;
    const add=(at,o,d,f)=>{if(d==null||f==null||d===f||now-new Date(at)>12*36e5)return;const pd=prob(d),pf=prob(f),gap=Math.abs(pd-pf);if(Math.max(pd,pf)<.12||gap<.008)return;out.push({id,at,...o,dk:d,fd:f,best:pd<pf?'dk':'fd',gap,more:Math.round(Math.abs(win(d)-win(f)))})};
    const at=file.at?.[id]||file.oddsAt;for(const [d,f] of same2(G?.draftkings,G?.fanduel)){for(const k of ['a','h']){if(d.sp[k][0]!=null&&d.sp[k][0]===f.sp[k][0])add(at,{t:'sp',k,n:d.sp[k][0]},d.sp[k][1],f.sp[k][1]);add(at,{t:'ml',k},d.ml[k],f.ml[k])}
      for(const k of ['o','u'])if(d.tot[k][0]!=null&&d.tot[k][0]===f.tot[k][0])add(at,{t:'tot',k,n:d.tot[k][0]},d.tot[k][1],f.tot[k][1])}
    for(const x of pr?.list||[]){const o={t:'prop',p:x.p,m:x.m};if(!x.dk||!x.fd)continue;
      if(x.dk[0]==null&&x.fd[0]==null){add(pr.at,{...o,k:'yes'},x.dk[1],x.fd[1]);continue}
      const nd=Math.floor(x.dk[0])+1,nf=Math.floor(x.fd[0])+1;if(nd===nf){add(pr.at,{...o,k:'o',n:x.dkn||x.fdn?null:x.dk[0],n1:nd},x.dk[1],x.fd[1]);add(pr.at,{...o,k:'u',n:x.dk[0]},x.dk[2],x.fd[2])}}}
  return out.sort((a,b)=>b.gap-a.gap)}
/* injuries, the players who matter most first */
const BIG={QB:0,RB:1,WR:1,TE:1,G:1,C:1,F:1,PG:1,SG:1,SF:1,PF:1,LW:1,RW:1,D:2},STAT={Out:0,'Injured Reserve':1,Doubtful:2,'Game-time decision':3,'Day-To-Day':4,Questionable:4,Probable:6};
const injSort=L=>[...(L||[])].sort((a,b)=>(a.pos==='QB'?0:1)-(b.pos==='QB'?0:1)||(STAT[a.st]??5)-(STAT[b.st]??5)||(BIG[a.pos]??3)-(BIG[b.pos]??3));
const injury=i=>({n:i.athlete?.displayName||'',pos:i.athlete?.position?.abbreviation||'',st:/GTD/.test(i.details?.fantasyStatus?.abbreviation||i.details?.fantasyStatus?.description||'')&&!/Reserve/.test(i.status)?'Game-time decision':i.status||'',part:[/not specified|undisclosed/i.test(i.details?.side||'x')?'':i.details?.side,i.details?.type].filter(Boolean).join(' '),ret:i.details?.returnDate||null,d:i.date||null});
/* ESPN roster -> {player: jersey number}. Football and hockey come in position groups, basketball as one list */
const numbers=r=>Object.fromEntries((r?.athletes||[]).flatMap(a=>a.items||[a]).filter(a=>a.jersey!=null&&a.jersey!==''&&(a.displayName||a.fullName)).map(a=>[person(a.displayName||a.fullName),String(a.jersey)]));
const positions=r=>Object.fromEntries((r?.athletes||[]).flatMap(a=>a.items||[a]).filter(a=>a.position?.abbreviation&&(a.displayName||a.fullName)).map(a=>[person(a.displayName||a.fullName),a.position.abbreviation]));
/* a plain jersey back in the team's two colors; the number takes whichever color can be read on it */
const lum=h=>{const v=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]},contrast=(a,b)=>{const x=lum(a)+.05,y=lum(b)+.05;return x>y?x/y:y/x},hex=c=>/^[0-9a-f]{6}$/i.test(c||'')?c:null;
function jersey(num,color,alt){let c=hex(color)||'3a4865',a=hex(alt)||'ffffff';if(contrast(c,a)<1.25)a=lum(c)>.4?'111111':'ffffff';const ink=contrast(c,a)>=3?a:lum(c)>.3?'111111':'ffffff',n=String(num??'').replace(/\D/g,'').slice(0,2);
  return `<svg class="jy" viewBox="0 0 48 46" aria-hidden="true"><path d="M15 2Q24 7 33 2L47 9L43 20L38 17.5V43Q24 46 10 43V17.5L5 20L1 9Z" fill="#${c}" stroke="#${lum(c)<.02&&lum(a)<.05?'8794a8':a}" stroke-width="1.6" stroke-linejoin="round"/>${n?`<text x="24" y="34" text-anchor="middle" font-size="${n.length>1?22:25}" font-weight="800" fill="#${ink}">${n}</text>`:''}</svg>`}
return {same2,positions,numbers,jersey,games,ladder,gaps,win,injury,injSort,nextWeek,archive,findGame,propList,teamProps,logLine,hoopLog,iceLog,person,initial,num,prob,fmt,pt,espnBook,better,outlook,record,rec,norm,apiGame};
});
