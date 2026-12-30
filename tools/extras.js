/* Side files for the newer pages, made after the hourly prices. Nothing here feeds the NFL model: it only reads what the model already published.
   node tools/extras.js OUTDIR   env: DATA=data.json from the data branch, HISTORY_DIR, NFL_ODDS=saved line rows
   moves.json  every spread, total and moneyline change, and the first price seen for each prop
   joint.json  how often the model's legs hit together in its simulated games (same-game parlays)
   links.json  the books' own bet ids, so a code or button can open the bet slip
   parlog.json practice record of what the suggested bets and parlay pages showed */
const fs=require('fs'),path=require('path'),P=require('../app/src/main/assets/preview-core.js'),Core=require('../app/src/main/assets/core.js'),Picks=require('../app/src/main/assets/picks-core.js'),Form=require('../app/src/main/assets/form-core.js');
const rd=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return null}},mins=t=>Math.round(new Date(t)/6e4);
const SP=['nfl','cfb','cbb','nba','nhl'],B=[['draftkings','dk'],['fanduel','fd']];
const push=(o,k,b,t,v)=>{if(v==null)return;const L=((o[k]=o[k]||{})[b]=o[k][b]||[]);if(!L.length||L[L.length-1][1]!==v&&L[L.length-1][0]<=t)L.push([t,v])};
function addGame(g,G,t){for(const [n,b] of B){const x=G?.[n];if(!x)continue;push(g,'s',b,t,x.sp?.h?.[0]);push(g,'t',b,t,x.tot?.o?.[0]);push(g,'m',b,t,x.ml?.h)}}
/* rows the NFL job has saved since the line opened there */
function seed(rows,gid){const g={},R=rows.filter(r=>r.gid===gid).sort((a,b)=>a.ts<b.ts?-1:1);for(const r of R){const b=/draft/i.test(r.book)?'dk':/fan/i.test(r.book)?'fd':null;if(!b)continue;const t=mins(r.ts);
  if(r.mkt==='spread'&&r.sel==='home')push(g,'s',b,t,r.point);else if(r.mkt==='total'&&r.sel==='over')push(g,'t',b,t,r.point);else if(r.mkt==='ml'&&r.sel==='home')push(g,'m',b,t,r.price)}return g}
function moves(old,files,rows,now=Date.now()){const M={at:new Date(now).toISOString()};
  for(const s of SP){const f=files[s],O=old?.[s]||{},N=M[s]={};if(!f)continue;
    for(const [id,e] of Object.entries(f.ev||{})){if(new Date(e.d)<now-6*36e5)continue;const g=N[id]=O[id]||(s==='nfl'?{...seed(rows,id)}:{});g.k=mins(e.d);
      const at=f.at?.[id]||f.oddsAt;if(at)addGame(g,f.games?.[id],mins(at));
      const pr=f.props?.[id];if(pr?.list?.length){g.p=g.p||{};const t=mins(pr.at);for(const x of pr.list){if(/\d$/.test(x.m))continue;const k=P.person(x.p)+'|'+x.m,q=g.p[k]=g.p[k]||{};for(const b of ['dk','fd'])if(!q[b]&&x[b]&&!x[b+'n']&&(x[b][0]!=null||x[b][1]!=null))q[b]=[x[b][0]??null,x[b][1]??null,t]}}}
    for(const [id,g] of Object.entries(O))if(!N[id]&&g.k>mins(now)-360)N[id]=g}
  return M}
/* counts of simulated games in which every leg of a 2, 3 or 4-leg set hits */
function joint(season,old,dir,now=Date.now()){const Live=require('./lib/v2-live.js'),Sim=require('./lib/sim.js'),V2=require('./lib/model-v2.js'),out={at:new Date(now).toISOString(),g:{}};
  const ids=Object.keys(season?.pregame||{}).filter(id=>{const g=season.slate?.find(x=>x.id===id);return g&&new Date(g.date)>now});
  if(ids.length&&ids.every(id=>old?.g?.[id]?.k&&old.g[id].gen===season.generated))return old;
  const H=Live.load(dir);if(!H?.recs?.length||!H.resid?.tuples?.length){console.log('joint: no history');return old||out}
  const fit=Live.fitLive(H,season.season,season.week);
  for(const id of ids){const gm=season.slate.find(x=>x.id===id),L=season.pregame[id].map((l,i)=>({...l,i})).filter(l=>l.pid&&l.rule);if(L.length<2)continue;
    const par=(team,opp,home)=>[...new Set(L.filter(l=>l.team===team).map(l=>l.pid))].map(pid=>fit.playerParams({abbr:team,opp,home,neutral:!!gm.neutral},pid)).filter(Boolean),o=gm.odds;
    const sim=Sim.simulateGame({center:o&&o.homeLine!=null&&o.ou!=null?{margin:-o.homeLine,total:o.ou}:null,fit,gameId:id+':pairs',home:gm.home,away:gm.away,neutral:gm.neutral,players:{home:par(gm.home,gm.away,true),away:par(gm.away,gm.home,false)},tuples:H.resid.tuples,n:12000});if(!sim)continue;
    const hit=(v,r)=>v!=null&&(r.kind==='atLeast'?v>=r.line:r.kind==='over'?v>r.line:v<r.line),V=L.filter(l=>sim.stats[l.pid]).map(l=>{const h=new Uint8Array(sim.n);for(let i=0;i<sim.n;i++)h[i]=hit(Sim.legValue(sim,l,i,gm.home),l.rule)?1:0;return {l,h}}),j={},m={};
    for(const v of V)m[v.l.i]=v.h.reduce((a,b)=>a+b,0);
    const go=(s,c,w)=>{for(let k=s;k<V.length;k++){if(c.some(x=>x.l.pid===V[k].l.pid))continue;const z=new Uint8Array(sim.n);let t=0;for(let i=0;i<sim.n;i++)t+=z[i]=(w?w[i]:1)&V[k].h[i];if(t<sim.n*.08)continue;const d=[...c,V[k]];if(d.length>1)j[d.map(x=>x.l.i).join(',')]=t;if(d.length<4)go(k+1,d,z)}};go(0,[],null);
    out.g[id]={gen:season.generated,n:sim.n,k:season.pregame[id].map(l=>Picks.slipKey(l)),m,j}}
  return out}
/* bet slip ids, only for bets the pages can show: the model's legs and the game lines */
function links(old,raw,season,file,now=Date.now()){const out={at:new Date(now).toISOString(),g:{}};
  for(const [g,e] of Object.entries(file?.ev||{})){if(new Date(e.d)<now)continue;const R=raw?.[g]||old?.g?.[g];if(!R)continue;const want=new Set((season?.pregame?.[g]||[]).concat(...['td','yds'].flatMap(k=>(season?.daily?.[k]||[]).map(d=>d.legs.filter(l=>l.game===g)))).map(l=>Picks.slipKey(l)).filter(Boolean));
    const o=out.g[g]={};for(const b of ['dk','fd'])if(R[b]){o[b]={};for(const [k,v] of Object.entries(R[b]))if(/^(ml|sp|tot)\|/.test(k)||want.has(k))o[b][k]=v}}
  return out}
/* practice record: each page's picks are written down once, the first time they show inside 24 hours of kickoff, then graded from the box score */
const keep=x=>({gid:x.gid,t:x.t,p:x.p,team:x.team,h:x.h,rule:x.rule,stat:x.stat,line:x.line,side:x.side,bet:x.t==='prop'?x.bet:Picks.teamBet(x),m:+x.m.toFixed(4),px:x.px});
function note(log,season,file,J,now=Date.now()){const O=log.open,add=(k,kind,L,extra)=>{if(log.seen[k])return;log.seen[k]=mins(now);O.push({k,kind,at:mins(now),legs:L.map(keep),...extra})},soon=g=>{const d=new Date(file.ev[g].d)-now;return d>0&&d<24*36e5};
  for(const g of Picks.upcoming(file,now).filter(soon)){if(!file.props?.[g])continue;
    if(!log.seen['g:'+g]){const good=Picks.game(g,season,file).good.slice(0,3);if(good.length){log.seen['g:'+g]=mins(now);for(const x of good)add(`s:${g}:${x.p}:${x.bet}`,'single',[x],{bk:x.bk,price:x.px[x.bk],p:x.m})}}
    for(const s of Picks.same(g,season,file,J)||[])add(`sg:${g}:${s.title}`,'same',s.legs,{bk:s.bk,p:+s.p.toFixed(4)})}
  const day=new Date(now).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
  for(const [kind,L] of [['players',Picks.players(season,file,now)],['teams',Picks.teams(season,file,now)]])for(const s of L)if(s.ok&&s.legs.some(x=>soon(x.gid)))add(`${kind}:${day}:${s.legs.length}:${s.title||''}`,kind,s.legs,{bk:s.bk,price:Picks.am(s.T[s.bk]),p:+s.p.toFixed(4)})}
/* the tournament bet pages: same idea, one entry per pick. t = cfp or mm, f = that sport's price file. sp says how to read the box score */
function noteTour(log,t,sp,f,now=Date.now()){const ids=Object.entries(f?.ev||{}).filter(([,e])=>{const d=new Date(e.d)-now;return e.big&&d>0&&d<24*36e5}).map(([k])=>k),add=(k,kind,L,x)=>{if(log.seen[k])return;log.seen[k]=mins(now);log.open.push({k,kind,sp,at:mins(now),legs:L.map(l=>({gid:l.gid,t:'prop',sp,p:l.p,team:l.team,tid:l.tid,stat:l.stat,key:l.key,bet:l.bet,m:+l.m.toFixed(4),px:l.px})),...x})};
  for(const g of ids)if(!log.seen['t:'+g]){const S=Form.singles([g],f,3);if(!S.length)continue;log.seen['t:'+g]=mins(now);for(const x of S)add(`t:${g}:${x.sk}`,t+'-single',[x],{bk:x.bk,price:x.px[x.bk],p:x.m});for(const s of Form.same(g,f))add(`tg:${g}:${s.title}`,t+'-same',s.legs,{bk:s.bk,p:+s.p.toFixed(4)})}
  if(ids.length>1){const day=new Date(now).toLocaleDateString('en-CA',{timeZone:'America/New_York'});for(const s of Form.players(ids,f))add(`tp:${t}:${day}:${s.legs.length}`,t+'-players',s.legs,{bk:s.bk,price:Picks.am(s.T[s.bk]),p:+s.p.toFixed(4)})}}
function legWon(l,sum){if(l.sp){if(!sum?.header?.competitions?.[0]?.status?.type?.completed)return null;const pl=l.sp==='cbb'?P.hoopLog(sum,l.tid):Object.fromEntries(Object.values(Core.extract(sum,l.tid,{id:l.gid})?.players||{}).filter(p=>p.pass||p.rush||p.rec).map(p=>[p.full||p.name,P.logLine(p)])),name=Object.keys(pl||{}).find(n=>P.person(n)===P.person(l.p))||Object.keys(pl||{}).find(n=>P.initial(n)===P.initial(l.p));if(!name)return 'push';
    const v=P.games(l.stat,name,[{d:1,p:pl}])[0]?.v??0,n=+l.key.slice(1);return (l.key==='yes'?v>0:l.key[0]==='o'?v>=n:v<n)?1:0}
  const c=sum?.header?.competitions?.[0],T=c?.competitors||[];if(!c?.status?.type?.completed)return null;const h=T.find(x=>x.homeAway==='home'),a=T.find(x=>x.homeAway==='away');
  if(l.t!=='prop'){const m=+h.score-+a.score,mine=l.team===l.h?m:-m;if(l.t==='TOT'){const d=+h.score+ +a.score-l.line;return d===0?'push':(d>0)===(l.side==='over')?1:0}const d=mine+(l.t==='SPR'?l.line:0);return d===0?'push':d>0?1:0}
  let v=null;for(const t of [h,a]){const pl=Core.extract(sum,t.id,{id:l.gid})?.players||{};for(const p of Object.values(pl))if(P.person(p.full||p.name)===P.person(l.p)){const [k,q]=l.stat.split('.');v=l.stat==='td'?(p.rush?.td||0)+(p.rec?.td||0):p[k]?.[q==='rec'?'rec':q]??0}}
  if(v==null)return 'push';   // never played: books void it
  const r=l.rule;return (r.kind==='atLeast'?v>=r.line:r.kind==='over'?v>r.line:v<r.line)?1:0}
async function grade(log,get,now=Date.now()){const ids=new Map(log.open.flatMap(b=>b.legs.map(l=>[l.gid,l.sp]))),S={};
  for(const [id,sp] of ids)try{const j=await get(id,sp);if(j?.header?.competitions?.[0]?.status?.type?.completed)S[id]=j}catch(e){}
  log.open=log.open.filter(b=>{const R=b.legs.map(l=>S[l.gid]?legWon(l,S[l.gid]):null);if(R.includes(0)||!R.includes(null)){const live=b.legs.filter((_,i)=>R[i]===1),won=!R.includes(0),t=log.tot[b.kind]=log.tot[b.kind]||{n:0,w:0,l:0,push:0,exp:0,profit:0};
      if(won&&!live.length)t.push++;else{t.n++;t.exp+=b.p;won?t.w++:t.l++;if(b.price!=null)t.profit+=won?100*(live.reduce((q,l)=>q*Picks.dec(l.px[b.bk]),1)-1):-100}return false}return now/6e4-b.at<14*1440});
  for(const k of Object.keys(log.seen))if(now/6e4-log.seen[k]>21*1440)delete log.seen[k]}
module.exports={noteTour,links,moves,seed,note,grade,legWon,joint,push};
if(require.main===module)(async()=>{const OUT=process.argv[2],f=n=>path.join(OUT,n+'.json'),files=Object.fromEntries(SP.map(s=>[s,rd(f(s))])),save=(n,o)=>fs.writeFileSync(f(n),JSON.stringify(o));
  let rows=[];try{rows=fs.readFileSync(process.env.NFL_ODDS,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch(e){return {}}}).filter(r=>r.ko&&new Date(r.ko)>Date.now())}catch(e){}
  const M=moves(rd(f('moves')),files,rows);save('moves',M);console.log('line history',SP.map(s=>s+' '+Object.keys(M[s]).length).join(', '));
  const season=rd(process.env.DATA);if(!season)return console.log('no NFL data file');
  const K=links(rd(f('links')),rd(process.env.SLIPS||''),season,files.nfl);save('links',K);console.log('bet slip links',Object.keys(K.g).length,'games');
  const t=Date.now(),J=joint(season,rd(f('joint')),process.env.HISTORY_DIR);save('joint',J);console.log('same-game chances',Object.keys(J.g).length,'games in',Date.now()-t,'ms');
  const log=rd(f('parlog'))||{since:new Date().toISOString(),open:[],seen:{},tot:{}};if(files.nfl?.ev){   // the same forecasts the pages use
    files.nfl.wx={};try{const Wx=require('../app/src/main/assets/wx.js'),B='https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',b=await (await fetch(B)).json(),nx=P.nextWeek(b),E=nx?(await (await fetch(B+nx)).json()).events:b.events;for(const e of E||[])if(files.nfl.ev[e.id]&&new Date(e.date)>Date.now()){const w=await Wx.get(e.competitions[0].venue,e.date);if(w)files.nfl.wx[e.id]=w}}catch(e){console.log('forecasts',e.message)}
    console.log('forecasts',Object.keys(files.nfl.wx).length);note(log,season,files.nfl,J)}
  if(files.cfb?.ev)noteTour(log,'cfp','cfb',files.cfb);if(files.cbb?.ev)noteTour(log,'mm','cbb',files.cbb);
  await grade(log,async (id,sp)=>(await fetch(`https://site.api.espn.com/apis/site/v2/sports/${{cfb:'football/college-football',cbb:'basketball/mens-college-basketball'}[sp]||'football/nfl'}/summary?event=${id}`)).json());log.at=new Date().toISOString();save('parlog',log);console.log('practice record',JSON.stringify(log.tot),log.open.length,'open')})().catch(e=>{console.log('extras: '+e.message)});
