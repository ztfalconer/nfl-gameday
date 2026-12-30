/* Data for the college preview pages: DraftKings + FanDuel lines (The Odds API, 3 credits per sport per run) and records against the spread (ESPN, free).
   node tools/college-preview.js OUTDIR   env: ODDS_API_KEY. Separate from the NFL model and its data.
   Football: playoff games, priced only within 48 hours of one. Basketball: Top 25, Spartans and Sun Devils games, priced once a day, see lib/credit-plan.js.
   PropLine (free) prices everything; SharpAPI (free) fills in when it runs low, then The Odds API for the college lines.
   Credits: the NFL model's prices come first, so basketball stops at the floor in lib/credit-plan.js and the playoff at 40. */
const fs=require('fs'),path=require('path'),P=require('../app/src/main/assets/preview-core.js'),CFP=require('../app/src/main/assets/cfp-core.js'),Core=require('../app/src/main/assets/core.js'),OH=require('./lib/odds-history.js'),PL=require('./lib/propline.js'),SH=require('./lib/sharp.js');
const OUT=process.argv[2],KEY=process.env.ODDS_API_KEY,ES='https://site.api.espn.com/apis/site/v2/sports/',OA='https://api.the-odds-api.com/v4/sports';
const get=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u.replace(/apiKey=[^&]+/,'apiKey=***'));return r}, J=async u=>(await get(u)).json();
const pool=async(L,n,f)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<L.length)await f(L[i++])}))};
const etDay=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
const who=c=>{const a=c.find(q=>q.homeAway==='away'),h=c.find(q=>q.homeAway==='home');return {a:a.id,h:h.id,an:a.team.displayName,hn:h.team.displayName}};
const teams=e=>e.competitions[0].competitors, pre=e=>e.status.type.state==='pre';
const pl=(process.env.PROPLINE_KEY||'').trim()?PL.client(process.env.PROPLINE_KEY.trim()):null;
const sh=(process.env.SHARPAPI_KEY||'').trim()?SH.client(process.env.SHARPAPI_KEY.trim()):null,shLists={};
/* one game from SharpAPI, when PropLine is out of requests, down, or missing the game: {lines, props} or null. SH_MAX keeps a run inside its time limit */
const SH_MAX=+process.env.SH_MAX||110;
async function backup(plSport,e,I){if(!sh||sh.used()>SH_MAX)return null;
  try{const list=shLists[plSport]=shLists[plSport]||await sh.events(plSport),x=SH.find(list,I,e.date,/ncaa/.test(plSport));if(!x){console.log('SharpAPI: not listed',e.name);return null}
    const rows=await sh.odds(plSport,x.id),b=SH.lines(rows,plSport,x.flip);console.log('SharpAPI',e.name,rows.length,'prices');return Object.keys(b).length?{lines:b,props:SH.props(rows,plSport)}:null}catch(err){console.log('SharpAPI',e.name,err.message);return null}}
/* who's hurt, from ESPN's own list, for the teams in these games (ESPN has none for college teams) */
async function hurt(d,E,events){try{const L=(await J(E+'/injuries')).injuries||[],ids=new Set(events.flatMap(teams).map(t=>String(t.id)));if(!L.length)return;d.inj=Object.fromEntries(L.filter(t=>ids.has(String(t.id))).map(t=>[t.id,P.injSort((t.injuries||[]).map(P.injury)).slice(0,26)]));d.injAt=new Date().toISOString()}catch(err){console.log('injuries',err.message)}}
const evs=L=>Object.fromEntries(L.map(e=>{const c=teams(e),s=k=>{const t=c.find(q=>q.homeAway===k);return [String(t.id),t.team.abbreviation,t.team.shortDisplayName||t.team.location||t.team.displayName,t.team.color||'',t.team.alternateColor||'']};return [e.id,{d:e.date,a:s('away'),h:s('home')}]}));
/* jersey numbers from ESPN's rosters, only for players in the logs or the props, read once a day per team */
async function shirts(d,E,events,old){d.num={};await pool([...new Set(events.flatMap(teams).map(t=>String(t.id)))],4,async id=>{const o=old?.[id];if(o?.v===3&&Date.now()-new Date(o.at)<20*36e5){d.num[id]=o;return}
  try{const R=await J(`${E}/teams/${id}/roster`),m=P.numbers(R),p=P.positions(R);
    // big college rosters come back cut short: the rest are read off the box scores they played in
    const G=Object.entries(d.logs?.[id]||{}).sort((a,b)=>new Date(b[1].d)-new Date(a[1].d)),need=()=>G.find(([,g])=>!g.used&&Object.keys(g.p||{}).some(n=>m[P.person(n)]==null));
    for(let i=0,g;i<4&&(g=need());i++){g[1].used=1;const j=await J(`${E}/summary?event=${g[0]}`).catch(()=>null),t=j?.boxscore?.players?.find(x=>String(x.team?.id)===id);
      for(const a of (t?.statistics||[]).flatMap(x=>x.athletes||[]))if(a.athlete?.jersey!=null&&a.athlete.displayName)m[P.person(a.athlete.displayName)]??=String(a.athlete.jersey)}
    for(const [,g] of G)delete g.used;d.num[id]={at:new Date().toISOString(),v:3,m,p}}catch(err){if(o)d.num[id]=o;console.log('roster',id,err.message)}})}
let credits=null;const SLIP={};   // the books' own bet ids, for links that open a bet slip
const bbFloor=require('./lib/credit-plan.js')(etDay(Date.now()),new Date().toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short'}),+new Date().toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}));

const PROPS='player_pass_yds,player_rush_yds,player_reception_yds,player_receptions,player_anytime_td';
/* the hourly job: playoff games and games inside 6 hours every run, the rest of the day every 3 hours, later ones less often; RESERVE requests a day stay free for the live service */
const RESERVE=350, stale=(e,at,big)=>{const left=new Date(e.date)-Date.now();return left>0&&left<5*864e5&&(!at||Date.now()-new Date(at)>(big||left<6*36e5?40*6e4:left<864e5?2.7*36e5:6*36e5))};
async function sport({key,espn,odds,events,floor,due,props,plSport,plDue,hoops,big=null}){
  const file=path.join(OUT,key+'.json'),old=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{}, E=ES+espn;
  if(!events.length)return console.log(key,'no upcoming games');
  const d={at:old.at||{},games:old.games||{},props:old.props||{},logs:old.logs||{},ats:old.ats||{},seen:old.seen||{},oddsAt:old.oddsAt,sharp:old.sharp||{},checked:new Date().toISOString()};
  // against the spread: each finished game is read once and remembered
  const ids=[...new Map(events.flatMap(teams).map(t=>[t.id,t.team.abbreviation])).entries()];
  await pool(ids,4,async([id,abbr])=>{const L=d.seen[id]=d.seen[id]||{};
    try{const G=(await Promise.all([2,3].map(s=>J(`${E}/teams/${id}/schedule?seasontype=${s}`).catch(()=>({}))))).flatMap(s=>s.events||[]).filter(g=>(!L[g.id]||props&&!(d.logs[id]?.[g.id]?.v>=2))&&g.competitions[0].status?.type?.completed);
      await pool(G,4,async g=>{try{const j=await J(`${E}/summary?event=${g.id}`),hc=j.header.competitions[0].competitors,me=hc.find(x=>x.id===id),op=hc.find(x=>x.id!==id);
        const pc=j.pickcenter?.find(x=>x.spread!=null)||j.pickcenter?.[0],sg=me.homeAway==='home'?1:-1;
        L[g.id]={margin:+me.score-+op.score,points:+me.score+ +op.score,line:pc?.spread!=null?pc.spread*sg:null,total:pc?.overUnder??null};
        if(props&&hoops)(d.logs[id]=d.logs[id]||{})[g.id]={v:2,d:g.date,p:hoops==='ice'?P.iceLog(j,id):P.hoopLog(j,id)};
        else if(props){const pl=Core.extract(j,id,{id:g.id})?.players||{};(d.logs[id]=d.logs[id]||{})[g.id]={v:2,d:g.date,p:Object.fromEntries(Object.values(pl).filter(p=>p.pass||p.rush||p.rec).map(p=>[p.full||p.name,P.logLine(p)]))}}}catch(e){console.log('skip',g.id,e.message)}});
    }catch(e){console.log('schedule',abbr,e.message)}
    d.ats[id]={abbr,played:Object.keys(L).length,...P.record(Object.values(L))}});
  for(const k of Object.keys(d.seen))if(!ids.some(([id])=>id===k)&&Object.keys(d.seen).length>120){delete d.seen[k];delete d.ats[k]}
  console.log(key,Object.values(d.ats).map(r=>`${r.abbr} ${P.rec(r.w,r.l,r.p)} (${r.n} of ${r.played})`).join(', '));
  // PropLine first (free); The Odds API only fills in when it fails
  let done=0;const ask=pl&&plDue?events.filter(e=>stale(e,old.pv>=2?d.at[e.id]:null,big?.has(e.id))):[];
  if(ask.length){let list=null;const miss=[];try{list=await pl.events(plSport)}catch(err){console.log(key,err.message)}
    for(const e of ask){const c=teams(e),I=who(c),low=pl.left()!=null&&pl.left()<RESERVE,x=list&&!low?PL.find(list,I,e.date):null;let b=null,L=[],from='PropLine';
      if(x)try{const o=await pl.odds(plSport,x.id,props);b=PL.lines(o,I);if(props)L=PL.props(o)}catch(err){miss.push(e.name+' ('+err.message+')')}
      if(!b||!Object.keys(b).length){const s=await backup(plSport,e,I);if(s){b=s.lines;L=props?s.props:[];from='SharpAPI'}}
      else if(new Date(e.date)-Date.now()<12*36e5&&SH.holes(b,L,props)){const s=await backup(plSport,e,I);if(s){b={...s.lines,...b};if(props)L=SH.fill(L,s.props);from='PropLine + SharpAPI'}}   // one book missing on game day
      const ts=new Date().toISOString();if(b&&Object.keys(b).length){d.games[e.id]=b;d.at[e.id]=ts;done++;if(/Sharp/.test(from))d.sharp[e.id]=1;else delete d.sharp[e.id]}else miss.push(e.name+(low?' (saving requests)':x?' (no lines)':''));
      if(L.length){console.log('props',e.name,L.length,'player lines from',from);d.props[e.id]={at:ts,list:L}}}
    if(done)d.oddsAt=new Date().toISOString();console.log(key,'priced',done,'of',ask.length,'| PropLine requests left today',pl.left(),'| SharpAPI used this run',sh?.used()??'off',miss.length?'| missing: '+miss.join('; '):'');
  }
  for(const k of Object.keys(d.games))if(!events.some(e=>e.id===k)){delete d.games[k];delete d.at[k];delete d.sharp[k]}
  if(done||pl&&(!plDue||!ask.length))console.log(key,'| Odds API credits left',credits);
  else if(KEY&&due(old)&&credits>=floor){
    const r=await get(`${OA}/${odds}/odds?apiKey=${KEY}&regions=us&markets=h2h,spreads,totals&oddsFormat=american&bookmakers=draftkings,fanduel`), list=await r.json();
    credits=+r.headers.get('x-requests-remaining');d.games={};const miss=[];
    for(const e of events){const a=teams(e).find(q=>q.homeAway==='away'),h=teams(e).find(q=>q.homeAway==='home'),b=P.apiGame(list,a.team.displayName,h.team.displayName,e.date);
      if(b&&Object.keys(b).length)d.games[e.id]=b;else miss.push(a.team.displayName+' @ '+h.team.displayName)}
    d.oddsAt=new Date().toISOString();console.log(key,'priced',Object.keys(d.games).length,'of',events.length,'| credits left',credits,miss.length?'| not listed: '+miss.join('; '):'');
  }else console.log(key,'kept the last prices | credits left',credits);
  // player props, one game at a time (5 credits): once inside 36 hours, again on game day
  if(props&&KEY&&!hoops){let list=null;
    for(const e of events){const left=new Date(e.date)-Date.now(),had=d.props[e.id];
      if(big&&!big.has(e.id)||left<=0||left>36*36e5||had&&!(left<12*36e5&&Date.now()-new Date(had.at)>8*36e5)||credits-5<floor)continue;
      try{list=list||await J(`${OA}/${odds}/events?apiKey=${KEY}`);   // free
        const a=teams(e).find(q=>q.homeAway==='away'),h=teams(e).find(q=>q.homeAway==='home'),x=P.findGame(list,a.team.displayName,h.team.displayName,e.date);if(!x){console.log('props: not listed',e.name);continue}
        const r=await get(`${OA}/${odds}/events/${x.id}/odds?apiKey=${KEY}&regions=us&markets=${PROPS}&oddsFormat=american&bookmakers=draftkings,fanduel`);credits=+r.headers.get('x-requests-remaining');
        const rows=OH.propRows(e.id,e.date,await r.json(),new Date().toISOString());console.log('props',e.name,rows.length,'prices | credits left',credits);
        if(rows.length||!had)d.props[e.id]={at:new Date().toISOString(),list:P.propList(rows)}}catch(err){console.log('props',e.name,err.message)}}
    }
  for(const k of Object.keys(d.props))if(!events.some(e=>e.id===k))delete d.props[k];
  for(const k of Object.keys(d.logs))if(!ids.some(([id])=>id===k))delete d.logs[k];
  d.pv=2;d.ev=evs(events);if(big)for(const k of big)if(d.ev[k])d.ev[k].big=1;if(!/college/.test(espn))await hurt(d,E,events);
  await shirts(d,E,events,old.num);
  fs.writeFileSync(file,JSON.stringify(d));
}
(async()=>{
  fs.mkdirSync(OUT,{recursive:true});
  if(KEY){const r=await get(`${OA}?apiKey=${KEY}`);credits=+r.headers.get('x-requests-remaining')}   // this call is free
  // college football: the playoff, plus every other bowl, or the Top 25 and my teams during the season. Only the playoff may spend Odds API credits
  const year=CFP.season(new Date()),real=e=>pre(e)&&teams(e).every(t=>+t.id>0);
  const po=year?((await J(CFP.feed(year))).events||[]).filter(real):[],wk=((await J(ES+'football/college-football/scoreboard?groups=80&limit=400').catch(()=>({}))).events||[]).filter(e=>real(e)&&(e.season?.type===3||teams(e).some(t=>(t.curatedRank?.current||99)<=25||['127','9'].includes(t.id))));
  const big=new Set(po.map(e=>e.id));
  await sport({key:'cfb',espn:'football/college-football',odds:'americanfootball_ncaaf',events:[...new Map([...po,...wk].map(e=>[e.id,e])).values()].sort((a,b)=>new Date(a.date)-new Date(b.date)),big,floor:40,props:true,plSport:'football_ncaaf',plDue:true,
    due:o=>po.some(e=>new Date(e.date)-Date.now()<48*36e5)&&(!o.oddsAt||Date.now()-new Date(o.oddsAt)>10*36e5||po.some(e=>!o.games?.[e.id]))});
  // NFL playoffs: reuse the lines the NFL job saved on the ledger branch
  const led=process.env.NFL_ODDS;if(led&&fs.existsSync(led)){const rows=fs.readFileSync(led,'utf8').trim().split('\n').map(l=>{try{return JSON.parse(l)}catch(e){return {}}}).filter(r=>r.ko&&new Date(r.ko)>Date.now());
    const d=P.archive(rows);
    // this week and the playoffs: fresher lines and more prop types from PropLine (display only, the model keeps its own source)
    if(pl)try{let old={};try{old=JSON.parse(fs.readFileSync(path.join(OUT,'nfl.json')))}catch(e){}
      const y=new Date(Date.now()-180*864e5).getUTCFullYear(),F=`${ES}football/nfl/scoreboard`,now=await J(F).catch(()=>({})),nx=P.nextWeek(now),all=(await Promise.all([F,...(nx?[F+nx]:[]),...[1,2,3,5].map(w=>`${F}?seasontype=3&week=${w}&dates=${y}`)].map(u=>J(u).catch(()=>({}))))).flatMap(j=>j.events||[]);
      const ev=[...new Map(all.map(e=>[e.id,e])).values()].filter(e=>pre(e)&&teams(e).every(t=>+t.id>0));d.at={};d.sharp={};
      for(const e of ev){const t=old.at?.[e.id];if(t){d.at[e.id]=t;if(old.sharp?.[e.id])d.sharp[e.id]=1;if(old.games?.[e.id])d.games[e.id]=old.games[e.id];if(old.props?.[e.id])d.props[e.id]=old.props[e.id]}}
      d.pv=2;const ask=ev.filter(e=>stale(e,old.pv>=2?d.at[e.id]:null,e.season?.type===3));let n=0,list=null;if(ask.length)try{list=await pl.events('football_nfl')}catch(err){console.log('nfl',err.message)}
      for(const e of ask){const c=teams(e),I=who(c),x=list&&!(pl.left()<RESERVE)?PL.find(list,I,e.date):null;let b=null,L=[];
        if(x)try{const o=await pl.odds('football_nfl',x.id,true);b=PL.lines(o,I);L=PL.props(o);SLIP[e.id]=PL.slips(o,I)}catch(err){console.log('nfl',e.name,err.message)}
        if(!b||!Object.keys(b).length){const s=await backup('football_nfl',e,I);if(s){b=s.lines;L=s.props;d.sharp[e.id]=1}}else delete d.sharp[e.id];
        const ts=new Date().toISOString();if(b&&Object.keys(b).length){d.games[e.id]=b;d.at[e.id]=ts;d.oddsAt=ts;n++}if(L.length)d.props[e.id]={at:ts,list:L}}
      d.ev=evs(ev);await hurt(d,ES+'football/nfl',ev);await shirts(d,ES+'football/nfl',ev,old.num);
      console.log('nfl priced',n,'of',ask.length,'due,',ev.length,'upcoming | PropLine requests left today',pl.left())
    }catch(err){console.log('nfl',err.message)}
    fs.writeFileSync(path.join(OUT,'nfl.json'),JSON.stringify(d));if(process.env.SLIPS)fs.writeFileSync(process.env.SLIPS,JSON.stringify(SLIP));console.log('nfl games with lines',Object.keys(d.games).length,'as of',d.oddsAt)}
  // basketball: today's Top 25 (every tournament game in March) plus my teams
  const b=(await J(ES+'basketball/mens-college-basketball/scoreboard?groups=50&limit=400&dates='+etDay(Date.now()).replace(/-/g,''))).events||[];
  await sport({key:'cbb',espn:'basketball/mens-college-basketball',odds:'basketball_ncaab',floor:bbFloor??Infinity,plSport:'basketball_ncaab',plDue:true,props:true,hoops:true,
    events:b.filter(e=>pre(e)&&(teams(e).some(t=>(t.curatedRank?.current||99)<=25||['127','9'].includes(t.id))||/NCAA.*Championship/i.test(e.competitions[0].notes?.[0]?.headline||''))),
    due:o=>bbFloor!=null&&(!o.oddsAt||etDay(o.oddsAt)!==etDay(Date.now()))});
  // mark the NCAA tournament games, for the March Madness bets page
  try{const file=path.join(OUT,'cbb.json'),d=JSON.parse(fs.readFileSync(file)),M=b.filter(e=>/NCAA.*(Championship|Tournament)|March Madness/i.test(e.competitions[0].notes?.[0]?.headline||''));let n=0;for(const e of M)if(d.ev?.[e.id]){d.ev[e.id].big=1;n++}if(n)fs.writeFileSync(file,JSON.stringify(d))}catch(err){}
  // every other college game today: one request brings both books' lines for all of them (no player props, records or logs). x marks them
  if(pl&&!(pl.left()!=null&&pl.left()<RESERVE))try{const file=path.join(OUT,'cbb.json'),d=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{pv:2},more=b.filter(e=>pre(e)&&!d.ev?.[e.id]||d.ev?.[e.id]?.x&&pre(e)),keep=new Set(b.filter(pre).map(e=>e.id));
    for(const k of Object.keys(d.ev||{}))if(!keep.has(k)){delete d.ev[k];delete d.games?.[k];delete d.at?.[k]}
    if(more.length){const list=await pl.bulk('basketball_ncaab'),V=evs(more);let n=0;d.ev=d.ev||{};d.games=d.games||{};d.at=d.at||{};
      for(const e of more){const I=who(teams(e)),x=PL.find(list,I,e.date),L=x?PL.lines(x,I):{};if(!Object.keys(L).length)continue;d.ev[e.id]={...V[e.id],x:1};d.games[e.id]=L;d.at[e.id]=new Date().toISOString();n++}
      console.log('cbb other games',n,'of',more.length,'| PropLine requests left today',pl.left());fs.writeFileSync(file,JSON.stringify(d))}}catch(err){console.log('cbb other games',err.message)}
  // NBA and NHL: every game today and tomorrow, from PropLine only
  for(const [key,espn,plSport,hoops] of [['nba','basketball/nba','basketball_nba',true],['nhl','hockey/nhl','hockey_nhl','ice']])try{
    const D=n=>etDay(Date.now()+n*864e5).replace(/-/g,''),ev=(await J(`${ES}${espn}/scoreboard?dates=${D(0)}`)).events||[],nx=(await J(`${ES}${espn}/scoreboard?dates=${D(1)}`)).events||[];
    await sport({key,espn,events:[...new Map([...ev,...nx].map(e=>[e.id,e])).values()].filter(pre),floor:Infinity,due:()=>false,props:true,plSport,plDue:!!pl,hoops});
  }catch(err){console.log(key,err.message)}
})().catch(e=>{console.error(String(e.message));process.exit(1)});
