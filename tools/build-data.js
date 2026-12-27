/* Builds data.json for the TV app (V1 + V2 per backtest promotion): every team's season (from ESPN box scores),
   the upcoming slate with odds and projections, and suggested parlays.
   Usage: node tools/build-data.js <data-dir>
   <data-dir> holds the previous run's cache.json; data.json, cache.json and status.json are written there.
   Optional env ODDS_API_KEY: pulls real player prop lines (The Odds API) once per game day. */
const fs=require('fs'), path=require('path');
const Core=require('../app/src/main/assets/core.js');
const Live=require('./lib/v2-live.js');
const Sim=require('./lib/sim.js');
const OH=require('./lib/odds-history.js');
const Portfolio=require('./portfolio.js');
const SIM_N=Math.max(5000,Math.min(50000,+(process.env.SIM_N||25000)));
const ESPN='https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const ODDS='https://api.the-odds-api.com/v4/sports/americanfootball_nfl';
const DIR=process.argv[2]||'data-out';
const FAV='DET';
fs.mkdirSync(DIR,{recursive:true});
const status={started:new Date().toISOString(),notes:[],errors:[]};
const note=m=>{console.log(m);status.notes.push(m)};
const warn=m=>{console.log('::warning::'+m);status.errors.push(m)};

async function get(url,tries=3){
  for(let i=0;i<tries;i++){
    try{const r=await fetch(url,{headers:{'User-Agent':'nfl-gameday-data'}});
      if(r.ok)return {json:await r.json(),headers:r.headers};
      if(r.status===404)throw new Error('404 '+url);
    }catch(e){if(i===tries-1)throw e}
    await new Promise(r=>setTimeout(r,1500*(i+1)));
  }
  throw new Error('failed '+url);
}
const J=async u=>(await get(u)).json;
async function pool(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;try{out[k]=await fn(items[k])}catch(e){warn(String(e.message||e));out[k]=null}}}));return out}

const etDay=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'America/New_York'});

(async()=>{
  const cacheFile=path.join(DIR,'cache.json');
  let cache={games:{},props:{}};
  try{cache=JSON.parse(fs.readFileSync(cacheFile,'utf8'));cache.props=cache.props||{}}catch(e){note('no previous cache')}

  // ---- where are we in the season
  const cur=await J(ESPN+'/scoreboard');
  const year=cur.season?.year, stype=cur.season?.type, week=cur.week?.number;
  note(`season ${year} type ${stype} week ${week}`);
  status.season=year;status.week=week;status.seasonType=stype;

  // ---- every game this season (regular season, plus postseason when we're in it)
  const weeks=[];
  const regLast=stype===2?week:18;
  for(let w=1;w<=regLast;w++)weeks.push([2,w]);
  if(stype===3)for(let w=1;w<=week;w++)weeks.push([3,w]);
  const boards=await pool(weeks,4,async([t,w])=>{
    try{return await J(`${ESPN}/scoreboard?dates=${year}&seasontype=${t}&week=${w}`)}
    catch(e){return await J(`${ESPN}/scoreboard?seasontype=${t}&week=${w}`)}
  });
  const events=new Map(), teams={};
  boards.forEach((b,i)=>(b?.events||[]).forEach(ev=>{ev._week=weeks[i][1];ev._stype=weeks[i][0];events.set(ev.id,ev)}));
  (cur.events||[]).forEach(ev=>{if(!events.has(ev.id)){ev._week=week;ev._stype=stype;events.set(ev.id,ev)}});
  for(const ev of events.values())for(const c of ev.competitions?.[0]?.competitors||[]){
    const t=c.team||{};
    if(t.abbreviation&&!teams[t.abbreviation])teams[t.abbreviation]={id:t.id,abbr:t.abbreviation,name:t.shortDisplayName||t.name,full:t.displayName,color:t.color,alt:t.alternateColor,logo:t.logo,games:[]};
  }
  note(`${events.size} games found, ${Object.keys(teams).length} teams`);

  // ---- box scores for completed games not cached yet
  const done=[...events.values()].filter(ev=>ev.competitions?.[0]?.status?.type?.completed||ev.status?.type?.completed);
  const todo=done.filter(ev=>!cache.games[ev.id]);
  note(`${done.length} completed, ${todo.length} new box scores to fetch`);
  await pool(todo,6,async ev=>{
    const sum=await J(`${ESPN}/summary?event=${ev.id}`);
    const recs={};
    for(const c of ev.competitions[0].competitors){
      const r=Core.extract(sum,c.id||c.team?.id,{id:ev.id,date:ev.date,week:ev._week});
      if(r)recs[c.id||c.team?.id]=r;
    }
    if(Object.keys(recs).length===2)cache.games[ev.id]={date:ev.date,week:ev._week,recs};
    else warn('could not read box score '+ev.id);
  });

  // ---- team seasons
  const byId={};Object.values(teams).forEach(t=>byId[t.id]=t);
  for(const g of Object.values(cache.games))for(const [tid,r] of Object.entries(g.recs))if(byId[tid])byId[tid].games.push(r);
  Object.values(teams).forEach(t=>t.games.sort((a,b)=>new Date(a.date)-new Date(b.date)));
  const seasons={};Object.values(teams).forEach(t=>seasons[t.abbr]=Core.season(t.games));
  // Model V2: fitted on the stored 2021-present history; used only for markets the backtest promoted
  let V2fit=null,HIST=null,active={};
  try{HIST=Live.load(process.env.HISTORY_DIR);if(HIST&&HIST.recs.length){V2fit=Live.fitLive(HIST,year,week);active=HIST.validation?.activeModel||{}}}catch(e){warn('V2 unavailable: '+e.message)}
  status.v2={loaded:!!V2fit,active,historyGames:HIST?HIST.recs.length/2:0};note(V2fit?`V2 fitted on ${HIST.recs.length/2} games; active: ${JSON.stringify(active)}`:'V2 not loaded (no history); V1 only');
  const lg=Core.league(seasons);

  // ---- slate: games not started yet in the next 7 days
  const now=Date.now();
  let upcoming=[...events.values()].filter(ev=>(ev.competitions?.[0]?.status?.type?.state||ev.status?.type?.state)==='pre'&&new Date(ev.date)-now<7*864e5&&new Date(ev.date)>now-3*3600e3);
  if(!upcoming.length&&stype===2&&week<18){ // between weeks: look at next week
    try{const nb=await J(`${ESPN}/scoreboard?dates=${year}&seasontype=2&week=${week+1}`);upcoming=(nb.events||[]).filter(ev=>new Date(ev.date)-now<7*864e5)}catch(e){}
  }
  upcoming.sort((a,b)=>new Date(a.date)-new Date(b.date));
  const parlayDay=upcoming.length?etDay(upcoming[0].date):null;
  note(`${upcoming.length} upcoming games; parlay day ${parlayDay}`);

  // ---- real prop lines (optional, budget-aware: once per game per ~12h, only for the parlay day)
  // ESPN-only configuration: the optional Odds API integration stays in the code but is off unless ESPN_ONLY=0
  const ESPN_ONLY=process.env.ESPN_ONLY!=='0';
  const key=ESPN_ONLY?null:process.env.ODDS_API_KEY;
  status.espnOnly=ESPN_ONLY;
  let oddsEvents=[];
  // credit budget (free plan 500/month; 5 player markets x 1 region = 5 credits per game): one fetch per game, inside 24h of kickoff, stop below 30 left
  const PROP_WINDOW=24*3600e3, CREDIT_FLOOR=30;
  const CLOSE_WINDOW=2.5*3600e3, nowISO=new Date().toISOString(), oddsRows=[];
  const needProps=upcoming.filter(ev=>{const dt=new Date(ev.date)-Date.now();return dt>0&&dt<=PROP_WINDOW&&!cache.props[ev.id]});
  const lowCredits=cache.oddsRemaining!=null&&+cache.oddsRemaining<CREDIT_FLOOR;
  // credit priority: (1) closing snapshot for every game already carrying portfolio bets (inside 3h of kickoff),
  // (2) first snapshots for new games and (3) daily game lines only from credits left after reserving those closings
  const left=()=>cache.oddsRemaining==null?Infinity:+cache.oddsRemaining;
  const pendingClose=upcoming.filter(ev=>cache.props[ev.id]&&!cache.props[ev.id].closeAt&&new Date(ev.date)>Date.now()).length;
  const needClose=upcoming.filter(ev=>{const dt=new Date(ev.date)-Date.now();return dt>0&&dt<=CLOSE_WINDOW&&cache.props[ev.id]&&!cache.props[ev.id].closeAt});
  const closeIds=new Set();{let n=0;for(const ev of needClose){if(left()-5*(n+1)>=CREDIT_FLOOR){closeIds.add(ev.id);n++}}}
  if(needClose.length>closeIds.size)note(`odds api: ${needClose.length-closeIds.size} closing snapshots skipped: credits at the floor`);
  const reserve=CREDIT_FLOOR+5*pendingClose;   // every bet game keeps 5 credits for its close
  const firstIds=new Set();{let n=0;for(const ev of needProps.sort((a,b)=>new Date(a.date)-new Date(b.date))){if(left()-5*closeIds.size-5*(n+1)-5*(n+1)>=reserve){firstIds.add(ev.id);n++}}} // a new game also reserves its own close
  if(needProps.length>firstIds.size)note(`odds api: ${needProps.length-firstIds.size} first snapshots deferred to keep closing odds for existing bets`);
  if(key&&lowCredits)warn(`odds api: ${cache.oddsRemaining} credits left, below the floor of ${CREDIT_FLOOR}; skipping`);
  if(key&&!lowCredits&&(firstIds.size||closeIds.size)){
    try{const r=await get(`${ODDS}/events?apiKey=${key}`);oddsEvents=r.json||[];note(`odds api: ${oddsEvents.length} events, ${needProps.length} games to price`);const rem=r.headers.get('x-requests-remaining');if(rem!=null)cache.oddsRemaining=rem}catch(e){warn('odds api events: '+e.message)}
  }else if(key)note('odds api: nothing to fetch this run');
  if(!key)note(ESPN_ONLY?'ESPN-only mode: player legs are statistical milestones':'no ODDS_API_KEY: player legs are statistical milestones');
  status.oddsRemaining=cache.oddsRemaining??null;

  const closesTaken=[];
  const slate=await pool(upcoming,4,async ev=>{
    const c=ev.competitions[0];
    const H=c.competitors.find(x=>x.homeAway==='home').team, A=c.competitors.find(x=>x.homeAway==='away').team;
    let odds=null;
    let injuries={};
    try{const s=await J(`${ESPN}/summary?event=${ev.id}`);const pc=(s.pickcenter||[]).find(p=>p.details)||s.pickcenter?.[0];odds=Core.parseOdds(pc,H.abbreviation,A.abbreviation);
      for(const t of s.injuries||[])injuries[t.team?.abbreviation]=(t.injuries||[]).map(i=>({id:i.athlete?.id,status:i.status}))}catch(e){}
    if(!odds||odds.homeLine==null)odds=Core.parseOdds(c.odds?.[0],H.abbreviation,A.abbreviation)||odds;
    const gm={id:ev.id,date:ev.date,away:A.abbreviation,home:H.abbreviation,net:c.broadcasts?.[0]?.names?.[0]||'',odds};
    oddsRows.push(...OH.espnRows(gm,nowISO));
    const SA=seasons[gm.away],SH=seasons[gm.home];
    if(SA&&SH&&SA.G&&SH.G)gm.proj=Core.project(SA,SH,lg);
    // props
    let props=null;
    const oe=oddsEvents.find(o=>o.home_team===teams[gm.home]?.full&&o.away_team===teams[gm.away]?.full);
    if(key&&cache.props[ev.id]&&!closeIds.has(ev.id))props=cache.props[ev.id].props;
    else if(key&&oe&&!lowCredits&&(firstIds.has(ev.id)||closeIds.has(ev.id))){
      {
        try{
          const mk='player_pass_yds,player_rush_yds,player_reception_yds,player_receptions,player_anytime_td';
          const r=await get(`${ODDS}/events/${oe.id}/odds?apiKey=${key}&regions=us&markets=${mk}&oddsFormat=american&bookmakers=draftkings,fanduel`);
          {const rem=r.headers.get('x-requests-remaining');if(rem!=null){cache.oddsRemaining=rem;status.oddsRemaining=rem}}
          props=flattenProps(r.json);
          oddsRows.push(...OH.propRows(ev.id,ev.date,r.json,nowISO));
          if(closeIds.has(ev.id)){cache.props[ev.id]={...cache.props[ev.id],props,closeAt:now};note(`closing props ${gm.away}@${gm.home}`);closesTaken.push({gid:ev.id,ts:nowISO,ko:ev.date})}
          else cache.props[ev.id]={at:now,props};
        }catch(e){warn('props '+gm.away+'@'+gm.home+': '+e.message)}
      }
    }
    gm.propsSource=props&&props.length?'book':'estimate';
    gm.legs=gm.proj?Core.gameLegs(gm,SA,SH,lg,props):[];
    for(const l of gm.legs)if(['ML','SPR','TOT'].includes(l.type)&&l.price!=null&&!l.book)l.book=odds?.provider||null;
    gm.v1legs=gm.legs.slice();
    if(V2fit&&gm.proj){
      try{
        gm.neutral=!!c.neutralSite;
        if(active.total==='v2'){const g2=Live.applyTotals(V2fit,gm,gm.legs);if(g2){gm.proj.total=g2.total;gm.proj.home=(g2.total+gm.proj.margin)/2;gm.proj.away=(g2.total-gm.proj.margin)/2;gm.proj.totalModel='v2'}}
        const v2p=[...Live.playerLegs(V2fit,HIST,gm,gm.away,gm.home,false,injuries[gm.away],active,props),...Live.playerLegs(V2fit,HIST,gm,gm.home,gm.away,true,injuries[gm.home],active,props)];
        if(v2p.length){gm.legs=[...gm.legs.filter(l=>l.type!=='PLY'&&l.type!=='TD'),...v2p];gm.playerModel='v2'}
        gm._inj=injuries;
        // joint simulation for same-game combinations (cached until inputs change)
        if(HIST.resid?.tuples?.length&&v2p.length){
          const params=(team,opp,isHome)=>[...new Set(v2p.filter(l=>l.team===team).map(l=>l.pid))].map(pid=>V2fit.playerParams({abbr:team,opp,home:isHome,neutral:gm.neutral},pid)).filter(Boolean);
          const players={home:params(gm.home,gm.away,true),away:params(gm.away,gm.home,false)};
          const key=JSON.stringify([SIM_N,HIST.validation?.generated,players,gm.odds?.homeLine,gm.odds?.ou]).length+':'+require('crypto').createHash('sha1').update(JSON.stringify([SIM_N,HIST.validation?.generated,players,Live.LIVE_TD,gm.odds?.homeLine,gm.odds?.ou])).digest('hex').slice(0,12);
          cache.sims=cache.sims||{};
          let sg=cache.sims[gm.id]&&cache.sims[gm.id].key===key?cache.sims[gm.id].sg:undefined;
          if(sg===undefined||!cache.sims[gm.id].details){const t0=Date.now();const sim=Sim.simulateGame({center:Live.LIVE_TD?.implied&&gm.odds?.homeLine!=null&&gm.odds?.ou!=null?{margin:-gm.odds.homeLine,total:gm.odds.ou}:null,fit:V2fit,gameId:gm.id,home:gm.home,away:gm.away,neutral:gm.neutral,players,tuples:HIST.resid.tuples,n:SIM_N});
            sg=sim?Live.sameGame(Sim,sim,gm,gm.legs,{fav:FAV}):null;
            // detail (why + scenarios) for every V2 yardage/reception leg of this game
            const details={};if(sim)for(const l of gm.legs.filter(l=>l.v==='v2'&&l.type==='PLY')){try{const d=Live.detail(V2fit,sim,gm,l);if(d)details[l.pid+'|'+l.rule.stat+'|'+l.rule.line]=d}catch(e){}}
            cache.sims[gm.id]={key,sg,details,at:Date.now()};note(`sim ${gm.away}@${gm.home}: ${SIM_N} games in ${Date.now()-t0} ms`)}
          const D=cache.sims[gm.id].details||{};for(const l of gm.legs)if(l.v==='v2'&&l.type==='PLY'){const d=D[l.pid+'|'+l.rule.stat+'|'+l.rule.line];if(d)l.detail=d}
          gm.sameGame=sg||null;
        }
      }catch(e){warn('V2 legs '+gm.away+'@'+gm.home+': '+e.message)}
    }
    return gm;
  });

  // ---- parlays for the next game day
  let dayGames=slate.filter(g=>g&&etDay(g.date)===parlayDay);
  if(dayGames.length<3&&slate.length)dayGames=slate.filter(g=>g&&new Date(g.date)-new Date(slate[0].date)<36*3600e3);
  // matchup pages only need the best few legs per game
  // EV is shown only for markets whose probabilities have been validated by the backtest
  const validated=new Set((()=>{try{return JSON.parse(fs.readFileSync(path.join(DIR,'validation.json'),'utf8')).validatedMarkets||[]}catch(e){return []}})());
  const mkt=l=>l.type==='ML'?'moneyline':l.type==='SPR'?'spread':l.type==='TOT'?'total':l.type==='TD'?'touchdown':'player';
  slate.forEach(g=>{if(!g)return;g.legs.forEach(l=>{l.evShow=l.kind==='market'&&l.ev!=null&&validated.has(mkt(l))});
    g.top={};for(const m of Object.keys(Core.SORTS))g.top[m]=Core.topLegs(g.legs,8,m)});
  const dayLegs=dayGames.flatMap(g=>g.legs);
  // keep each game's last pregame V2 forecasts for the live tracker (games drop off the slate at kickoff)
  cache.pregame=cache.pregame||{};
  for(const g of slate.filter(Boolean))if(new Date(g.date)>Date.now())cache.pregame[g.id]={date:g.date,legs:(g.legs||[]).filter(l=>l.v==='v2'&&l.pid&&(l.type==='PLY'||l.type==='TD')).sort((x,y)=>y.p-x.p).slice(0,12)};
  for(const id of Object.keys(cache.pregame))if(Date.now()-new Date(cache.pregame[id].date)>30*3600e3)delete cache.pregame[id];
  if(process.env.LEDGER_OUT)fs.writeFileSync(process.env.LEDGER_OUT,JSON.stringify({model:'v1',season:year,legs:slate.filter(Boolean).flatMap(g=>[...g.legs,...(g.v1legs||[]).filter(l=>!g.legs.includes(l))]),kickoff:Object.fromEntries(slate.filter(Boolean).map(g=>[g.id,g.date]))}));
  const pls=Core.parlays(dayLegs,{fav:FAV});
  // same-game combination: the Lions game if it is in the window, otherwise the first game with one
  const sgGame=dayGames.find(g=>g.sameGame&&(g.home===FAV||g.away===FAV))||dayGames.find(g=>g.sameGame);
  if(sgGame)pls.push(sgGame.sameGame);


  // trim team payloads: drop helper fields added by season()
  const outTeams={};
  for(const t of Object.values(teams))outTeams[t.abbr]={...t,games:t.games.map(g=>{const {ats,ouRes,...rest}=g;return rest})};

  let perf=null;try{const Perf=require('./lib/perf.js');perf={ledger:Perf.ledgerPerf(process.env.LEDGER_DIR),backtest:Perf.backtestSummary(process.env.HISTORY_DIR),active:HIST?.validation?.activeModel||null,validated:HIST?.validation?.validatedMarkets||[],espnOnly:ESPN_ONLY}}catch(e){warn('perf: '+e.message)}
  // daily parlays: every not-started game on the next game day (ET), best 3/5/10-leg TD and yardage combinations
  let daily=null;
  try{
    const pre=slate.filter(g=>g&&new Date(g.date)>Date.now()).sort((a,b)=>new Date(a.date)-new Date(b.date));
    const dd=pre.length?etDay(pre[0].date):null, dg=pre.filter(g=>etDay(g.date)===dd);
    if(V2fit&&HIST.resid?.tuples?.length&&dg.length){
      const t0=Date.now();
      const cands=dg.map(g=>{try{return Live.dailyCandidates(V2fit,HIST,g,g.legs||[],g._inj,Sim,HIST.resid.tuples,SIM_N)}catch(e){warn('daily '+g.away+'@'+g.home+': '+e.message);return null}});
      daily={date:dd,games:dg.map(g=>g.id),sims:SIM_N,...Live.dailyParlays(cands,[3,5,10])};
      note(`daily parlays: ${dg.length} games, ${cands.filter(Boolean).reduce((s,c)=>s+c.td.length+c.yds.length,0)} candidates, ${Date.now()-t0} ms`);
    }
  }catch(e){warn('daily parlays: '+e.message)}
  // the ledger snapshot also records daily parlays that have a quotable book price
  if(process.env.LEDGER_OUT&&daily&&fs.existsSync(process.env.LEDGER_OUT)){try{const lo=JSON.parse(fs.readFileSync(process.env.LEDGER_OUT,'utf8'));lo.daily=daily;fs.writeFileSync(process.env.LEDGER_OUT,JSON.stringify(lo))}catch(e){warn('ledger daily: '+e.message)}}

  // ---- odds archive: DraftKings + FanDuel game lines once per game day (3 credits), then movement-only rows to the ledger branch
  const etToday=etDay(Date.now());
  if(key&&!lowCredits&&cache.gameLinesDay!==etToday&&slate.some(g=>g&&new Date(g.date)-Date.now()<48*3600e3)&&(cache.oddsRemaining==null||+cache.oddsRemaining-3>=CREDIT_FLOOR+5*upcoming.filter(ev=>cache.props[ev.id]&&!cache.props[ev.id].closeAt&&new Date(ev.date)>Date.now()).length)){
    try{const r=await get(`${ODDS}/odds?apiKey=${key}&regions=us&markets=h2h,spreads,totals&oddsFormat=american&bookmakers=draftkings,fanduel`);
      const rem=r.headers.get('x-requests-remaining');if(rem!=null){cache.oddsRemaining=rem;status.oddsRemaining=rem}
      const gl=OH.gameLineRows(r.json,slate.filter(Boolean),teams,nowISO);oddsRows.push(...gl);cache.gameLinesDay=etToday;note(`odds api: game lines ${gl.length} quotes (DraftKings + FanDuel)`)}catch(e){warn('game lines: '+e.message)}
  }
  cache.oddsLast=cache.oddsLast||{};
  const fresh=OH.changed(oddsRows,cache.oddsLast);
  {const live=new Set(slate.filter(Boolean).map(g=>g.id));for(const k of Object.keys(cache.oddsLast))if(!live.has(k.split('|')[0]))delete cache.oddsLast[k]}
  if(process.env.LEDGER_DIR&&fresh.length){try{OH.append(process.env.LEDGER_DIR,year,fresh);note(`odds archive: ${fresh.length} new quotes`)}catch(e){warn('odds archive: '+e.message)}}
  // closes fetched before markers existed (still in the cache) are recorded once
  if(process.env.LEDGER_DIR){const have=OH.loadCloses(process.env.LEDGER_DIR);for(const [id,v] of Object.entries(cache.props))if(v.closeAt&&!have.has(id)&&!closesTaken.some(c=>c.gid===id))closesTaken.push({gid:id,ts:new Date(v.closeAt).toISOString()})}
  if(process.env.LEDGER_DIR&&closesTaken.length){try{OH.appendCloses(process.env.LEDGER_DIR,year,closesTaken)}catch(e){warn('close markers: '+e.message)}}
  // ---- simulated $100-per-bet portfolio, graded from the box scores
  let tracker=null;
  try{
    const games={};for(const r of HIST?.recs||[])if(r.home)games[r.gid]={home:r.abbr,away:r.opp};for(const g of slate)if(g)games[g.id]={home:g.home,away:g.away};
    tracker=Portfolio.compute({ledgerDir:process.env.LEDGER_DIR,recs:HIST?.recs||[],oddsRows:OH.load(process.env.LEDGER_DIR),closes:OH.loadCloses(process.env.LEDGER_DIR),slate:slate.filter(Boolean),games,active,snaps:require('./participation.js').load(process.env.HISTORY_DIR)});
    note(`portfolio: ${tracker.counts.pricedBets} priced bets, ${tracker.strategies[0].settled} settled`);
  }catch(e){warn('portfolio: '+e.message)}
  for(const g of slate)if(g){delete g._inj;delete g.legs;delete g.v1legs}
  const data={generated:new Date().toISOString(),season:year,week,seasonType:stype,teams:outTeams,
    perf,daily,tracker,pregame:Object.fromEntries(Object.entries(cache.pregame).map(([k,v])=>[k,v.legs])),slate:slate.filter(Boolean),day:{date:parlayDay,label:dayGames.length&&etDay(dayGames[dayGames.length-1].date)!==parlayDay?'next 36 hours':'today',games:dayGames.map(g=>g.id),parlays:pls}};
  fs.writeFileSync(path.join(DIR,'data.json'),JSON.stringify(data));
  // drop props for games long gone
  for(const [id,v] of Object.entries(cache.props))if(now-v.at>5*864e5)delete cache.props[id];
  for(const id of Object.keys(cache.props))if(!upcoming.some(ev=>ev.id===id)&&Date.now()-(cache.props[id].at||0)>3*86400e3)delete cache.props[id];
  fs.writeFileSync(cacheFile,JSON.stringify(cache));
  status.finished=new Date().toISOString();status.games=Object.keys(cache.games).length;status.slate=data.slate.length;status.parlays=pls.length;
  status.bytes=fs.statSync(path.join(DIR,'data.json')).size;
  fs.writeFileSync(path.join(DIR,'status.json'),JSON.stringify(status,null,1));
  note(`wrote data.json (${status.bytes} bytes), ${pls.length} parlays`);
})().catch(e=>{console.log('::error::'+(e.stack||e));status.fatal=String(e.stack||e);try{fs.writeFileSync(path.join(DIR,'status.json'),JSON.stringify(status,null,1))}catch(_){}process.exit(1)});

function flattenProps(ev){
  // one line per player+market: prefer DraftKings, then FanDuel, and only where both sides are posted
  const out=[], seen=new Set();
  const books=(ev.bookmakers||[]).sort((a,b)=>(a.key==='draftkings'?0:1)-(b.key==='draftkings'?0:1));
  for(const b of books)for(const m of b.markets||[]){
    const by={};
    for(const o of m.outcomes||[]){const k=o.description||o.name;(by[k]=by[k]||{})[o.name]=o}
    for(const [player,sides] of Object.entries(by)){
      const id=m.key+'|'+player; if(seen.has(id))continue;
      if(m.key==='player_anytime_td'){const y=sides.Yes||Object.values(sides)[0];if(y){out.push({mkt:m.key,player,yes:y.price,book:b.title});seen.add(id)}continue}
      if(sides.Over&&sides.Under){out.push({mkt:m.key,player,point:sides.Over.point,over:sides.Over.price,under:sides.Under.price,book:b.title});seen.add(id)}
    }
  }
  return out;
}
