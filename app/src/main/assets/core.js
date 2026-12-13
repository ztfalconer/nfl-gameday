/* Shared stats + betting model. Runs on the TV (browser) and in the GitHub data job (Node).
   - extract(): one game's ESPN summary -> compact record for one team
   - season(): a team's game records -> season aggregates (used by the season screen)
   - project(): matchup projection from two teams' seasons
   - legs() / parlays(): suggested bets for a slate of games
   Model numbers are simple statistical estimates, not guarantees. */
(function(root){
const n=v=>{const x=parseFloat(v);return isFinite(x)?x:0};
const pair=v=>{const m=/^(\d+)[\/-](\d+)$/.exec(String(v||''));return m?[+m[1],+m[2]]:[0,0]};
const mmss=v=>{const m=/^(\d+):(\d+)$/.exec(String(v||''));return m?(+m[1])*60+(+m[2]):0};

/* ---------- odds helpers ---------- */
const impl=ml=>ml==null||!isFinite(ml)?null:(ml<0?(-ml)/(-ml+100):100/(ml+100));
const toAm=p=>p<=0||p>=1?null:(p>=0.5?Math.round(-100*p/(1-p)):Math.round(100*(1-p)/p));
const amToDec=ml=>ml<0?1+100/(-ml):1+ml/100;
const decToAm=d=>d>=2?Math.round((d-1)*100):Math.round(-100/(d-1));
const fmtAm=ml=>ml==null?'':(ml>0?'+':'')+ml;
function Phi(z){ // standard normal CDF
  const t=1/(1+0.2316419*Math.abs(z)),d=0.3989423*Math.exp(-z*z/2);
  const p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
  return z>0?1-p:p;
}

/* ---------- odds from an ESPN pickcenter / scoreboard odds entry ---------- */
function parseOdds(o,homeAbbr,awayAbbr){
  if(!o)return null;
  const out={details:o.details||'',ou:o.overUnder!=null?n(o.overUnder):null,homeLine:null,
    mlHome:null,mlAway:null,homeSpreadPx:-110,awaySpreadPx:-110,overPx:-110,underPx:-110,provider:o.provider?.name||''};
  const m=/^([A-Z]{2,4})\s+([+-]?\d+(\.\d+)?)$/.exec(out.details);
  if(m)out.homeLine=m[1]===homeAbbr?+m[2]:-(+m[2]);
  else if(/^(EVEN|PK|PICK)/i.test(out.details))out.homeLine=0;
  else if(o.spread!=null)out.homeLine=n(o.spread);
  const ml=x=>{const v=x?.moneyLine??x?.moneyline;return v==null||v===''?null:n(v)};
  out.mlHome=ml(o.homeTeamOdds);out.mlAway=ml(o.awayTeamOdds);
  const sp=x=>{const v=x?.spreadOdds;return v==null||v===''?-110:n(v)};
  out.homeSpreadPx=sp(o.homeTeamOdds);out.awaySpreadPx=sp(o.awayTeamOdds);
  if(o.overOdds!=null)out.overPx=n(o.overOdds);
  if(o.underOdds!=null)out.underPx=n(o.underOdds);
  return out;
}

/* ---------- one game -> compact record for one team ---------- */
function extract(sum,teamId,meta){
  meta=meta||{};
  const comp=sum.header?.competitions?.[0]||{};
  const us=comp.competitors?.find(t=>t.id===teamId||t.team?.id===teamId);
  const them=comp.competitors?.find(t=>t!==us);
  if(!us||!them)return null;
  const rec={id:meta.id||sum.header?.id,date:meta.date||comp.date,week:meta.week??sum.header?.week,home:us.homeAway==='home',
    opp:them.team?.abbreviation,oppId:them.id||them.team?.id,pf:n(us.score),pa:n(them.score),line:null,ou:null,team:{},allowed:{},players:{}};
  const homeAbbr=(us.homeAway==='home'?us:them).team?.abbreviation, awayAbbr=(us.homeAway==='home'?them:us).team?.abbreviation;
  const pc=(sum.pickcenter||[]).find(p=>p.details)||sum.pickcenter?.[0];
  const od=parseOdds(pc,homeAbbr,awayAbbr);
  if(od){rec.ou=od.ou;if(od.homeLine!=null)rec.line=rec.home?od.homeLine:-od.homeLine}
  const bt=sum.boxscore?.teams||[];
  const get=(t,k)=>t?.statistics?.find(s=>s.name===k)?.displayValue;
  const pack=t=>{if(!t)return {};const td=pair(get(t,'thirdDownEff')),sk=pair(get(t,'sacksYardsLost')),pen=pair(get(t,'totalPenaltiesYards'));
    return {yds:n(get(t,'totalYards')),pass:n(get(t,'netPassingYards')),rush:n(get(t,'rushingYards')),fd:n(get(t,'firstDowns')),
      tdc:td[0],tda:td[1],to:n(get(t,'turnovers')),sacked:sk[0],pen:pen[1],top:mmss(get(t,'possessionTime'))}};
  rec.team=pack(bt.find(t=>t.team?.id===teamId));
  rec.allowed=pack(bt.find(t=>t.team?.id!==teamId));
  const side=sum.boxscore?.players?.find(p=>p.team?.id===teamId);
  for(const cat of side?.statistics||[]){
    const L=cat.labels||[], col=k=>L.indexOf(k);
    for(const a of cat.athletes||[]){
      const id=a.athlete?.id||a.athlete?.displayName; if(!id)continue;
      const p=rec.players[id]||(rec.players[id]={name:a.athlete?.shortName||a.athlete?.displayName,full:a.athlete?.displayName||'',jersey:a.athlete?.jersey||''});
      const v=k=>a.stats?.[col(k)];
      if(cat.name==='passing'){const ca=pair(v('C/ATT'));p.pass={c:ca[0],a:ca[1],yds:n(v('YDS')),td:n(v('TD')),int:n(v('INT'))}}
      if(cat.name==='rushing')p.rush={car:n(v('CAR')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
      if(cat.name==='receiving')p.rec={rec:n(v('REC')),tgt:n(v('TGTS')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
      if(cat.name==='defensive')p.def={tot:n(v('TOT')),sk:n(v('SACKS'))};
      if(cat.name==='interceptions')p.int={int:n(v('INT'))};
      if(cat.name==='kicking'){const fg=pair(v('FG')),xp=pair(v('XP'));p.kick={fgm:fg[0],fga:fg[1],xpm:xp[0],xpa:xp[1],pts:n(v('PTS')),lng:n(v('LONG'))}}
    }
  }
  // keep the file small: drop defenders with no tackles/sacks and anyone with nothing recorded
  for(const [id,p] of Object.entries(rec.players)){
    if(p.def&&!p.def.tot&&!p.def.sk)delete p.def;
    if(!p.pass&&!p.rush&&!p.rec&&!p.def&&!p.int&&!p.kick)delete rec.players[id];
  }
  return rec;
}

/* ---------- season aggregates for one team ---------- */
function season(games){
  games=games.slice().sort((a,b)=>new Date(a.date)-new Date(b.date));
  const G=games.length, avg=f=>G?games.reduce((s,g)=>s+f(g),0)/G:0;
  const W=games.filter(g=>g.pf>g.pa).length, T=games.filter(g=>g.pf===g.pa).length;
  const split=h=>{const gs=games.filter(g=>g.home===h);return {g:gs.length,w:gs.filter(g=>g.pf>g.pa).length,l:gs.filter(g=>g.pf<g.pa).length,pf:gs.length?gs.reduce((s,g)=>s+g.pf,0)/gs.length:0,pa:gs.length?gs.reduce((s,g)=>s+g.pa,0)/gs.length:0}};
  const ats=[0,0,0],ou=[0,0,0];
  games.forEach(g=>{
    g.ats=g.ouRes=null;
    if(g.line!=null){const m=g.pf-g.pa+g.line;ats[m>0?0:m<0?1:2]++;g.ats=m>0?'W':m<0?'L':'P'}
    if(g.ou!=null){const t=g.pf+g.pa-g.ou;ou[t>0?0:t<0?1:2]++;g.ouRes=t>0?'O':t<0?'U':'P'}
  });
  const ts=(o,k)=>avg(g=>g[o][k]||0);
  const third=o=>{const c=games.reduce((s,g)=>s+(g[o].tdc||0),0),a=games.reduce((s,g)=>s+(g[o].tda||0),0);return a?c/a:0};
  const side=o=>({yds:ts(o,'yds'),pass:ts(o,'pass'),rush:ts(o,'rush'),fd:ts(o,'fd'),third:third(o),to:ts(o,'to'),sacked:ts(o,'sacked'),pen:ts(o,'pen'),top:ts(o,'top')});
  const P={};
  games.forEach((g,gi)=>{for(const [id,p] of Object.entries(g.players||{})){
    const q=P[id]||(P[id]={id,name:p.name,full:p.full,jersey:p.jersey,log:[]});q.name=p.name;q.full=p.full||q.full;q.jersey=p.jersey||q.jersey;q.log[gi]=p;}});
  const players=Object.values(P);
  const stat=(q,cat)=>{
    const gs=q.log.map(x=>x&&x[cat]).filter(Boolean); if(!gs.length)return null;
    const sum=k=>gs.reduce((s,x)=>s+(x[k]||0),0), last=games.map((_,i)=>q.log[i]?.[cat]||null);
    return {g:gs.length,sum,per:k=>sum(k)/gs.length,last,vals:k=>gs.map(x=>x[k]||0),
      l3:k=>{const r=last.filter(Boolean).slice(-3);return r.length?r.reduce((s,x)=>s+(x[k]||0),0)/r.length:0},
      max:k=>Math.max(...gs.map(x=>x[k]||0))};
  };
  const tdGames=q=>q.log.filter(x=>x&&((x.rush?.td||0)+(x.rec?.td||0))>0).length;
  const played=q=>q.log.filter(Boolean).length;
  const l5=games.slice(-5);
  return {games,G,W,L:G-W-T,T,home:split(true),away:split(false),ats,ou,
    ppg:avg(g=>g.pf),papg:avg(g=>g.pa),tot:avg(g=>g.pf+g.pa),
    l5pf:l5.length?l5.reduce((s,g)=>s+g.pf,0)/l5.length:0,l5pa:l5.length?l5.reduce((s,g)=>s+g.pa,0)/l5.length:0,
    off:side('team'),def:side('allowed'),players,stat,tdGames,played};
}

/* ---------- league baselines ---------- */
function league(seasons){
  const S=Object.values(seasons).filter(s=>s.G);
  const m=f=>S.length?S.reduce((a,s)=>a+f(s),0)/S.length:0;
  return {ppg:m(s=>s.ppg)||22,pass:m(s=>s.def.pass)||215,rush:m(s=>s.def.rush)||115,
    rankAllowed:k=>{const arr=S.map(s=>s.def[k]).sort((a,b)=>a-b);return v=>arr.filter(x=>x<v).length+1}};
}

/* ---------- matchup projection ---------- */
const HFA=1.6, SD_MARGIN=13.5, SD_TOTAL=10.5;
function project(A,H,lg){ // A = away season, H = home season
  const sh=s=>s.G/(s.G+4); // shrink small samples toward league average
  const off=s=>lg.ppg+(s.ppg-lg.ppg)*sh(s), dfn=s=>lg.ppg+(s.papg-lg.ppg)*sh(s);
  // recent form gets a little weight
  const form=s=>s.G>=5?0.25*((s.l5pf-s.l5pa)-(s.ppg-s.papg))/2:0;
  const away=off(A)+dfn(H)-lg.ppg-HFA/2+form(A);
  const home=off(H)+dfn(A)-lg.ppg+HFA/2+form(H);
  const margin=home-away,total=home+away;
  return {away,home,margin,total,pHome:Phi(margin/SD_MARGIN)};
}

/* ---------- candidate legs for one game ---------- */
function gameLegs(gm,A,H,lg,props){
  const out=[], p=gm.proj, o=gm.odds; if(!p)return out;
  const fair2=(x,y)=>{const a=impl(x),b=impl(y);return a!=null&&b!=null?[a/(a+b),b/(a+b)]:null};
  const why=(t)=>t;
  // moneyline
  if(o&&o.mlHome!=null&&o.mlAway!=null){
    const f=fair2(o.mlHome,o.mlAway);
    [['home',p.pHome,o.mlHome,f[0],gm.home],['away',1-p.pHome,o.mlAway,f[1],gm.away]].forEach(([side,pm,ml,fi,tm])=>{
      out.push({game:gm.id,type:'ML',team:tm,label:`${tm} moneyline`,price:ml,p:pm,fair:fi,
        why:why(`Model win ${Math.round(pm*100)}% vs ${Math.round(fi*100)}% implied`)});
    });
  }
  // spread
  if(o&&o.homeLine!=null){
    const pc=Phi((p.margin+o.homeLine)/SD_MARGIN);
    const sideLine=(l)=>(l>0?'+':'')+l;
    out.push({game:gm.id,type:'SPR',team:gm.home,label:`${gm.home} ${sideLine(o.homeLine)}`,price:o.homeSpreadPx,p:pc,fair:impl(o.homeSpreadPx)/(impl(o.homeSpreadPx)+impl(o.awaySpreadPx)),
      why:`Proj. ${gm.home} by ${p.margin.toFixed(1)}; ATS ${H.ats.join('-')}`});
    out.push({game:gm.id,type:'SPR',team:gm.away,label:`${gm.away} ${sideLine(-o.homeLine)}`,price:o.awaySpreadPx,p:1-pc,fair:impl(o.awaySpreadPx)/(impl(o.homeSpreadPx)+impl(o.awaySpreadPx)),
      why:`Proj. ${gm.away} ${p.margin<0?'by '+(-p.margin).toFixed(1):'within '+p.margin.toFixed(1)}; ATS ${A.ats.join('-')}`});
  }
  // total
  if(o&&o.ou!=null){
    const po=Phi((p.total-o.ou)/SD_TOTAL);
    const fo=impl(o.overPx),fu=impl(o.underPx);
    out.push({game:gm.id,type:'TOT',label:`${gm.away}/${gm.home} over ${o.ou}`,price:o.overPx,p:po,fair:fo/(fo+fu),
      why:`Proj. total ${p.total.toFixed(1)}; O/U ${A.ou[0]}-${A.ou[1]} & ${H.ou[0]}-${H.ou[1]}`});
    out.push({game:gm.id,type:'TOT',label:`${gm.away}/${gm.home} under ${o.ou}`,price:o.underPx,p:1-po,fair:fu/(fo+fu),
      why:`Proj. total ${p.total.toFixed(1)}; avg game ${((A.tot+H.tot)/2).toFixed(1)}`});
  }
  // player milestones for both teams
  [[A,gm.away,H],[H,gm.home,A]].forEach(([S,abbr,Opp])=>out.push(...(props&&props.length?propLegs(S,abbr,Opp,lg,gm.id,props):playerLegs(S,abbr,Opp,lg,gm.id))));
  return out.map(calibrate);
}
/* Season hit rates and simple projections overstate certainty, so each estimate is
   blended with the sportsbook's own (no-vig) probability where one exists. */
const W_GAME=0.35, W_PROP=0.45;
function calibrate(l){
  l.model=l.p;
  if(l.fair!=null){const w=(l.type==='PLY'||l.type==='TD')?W_PROP:W_GAME;l.p=w*l.p+(1-w)*l.fair;l.edge=l.p-l.fair}
  else{l.p=0.8*l.p+0.2*0.5;l.edge=0}
  return l;
}

const MILES={
  recYds:{cat:'rec',k:'yds',steps:[20,25,30,40,50,60,70,80,90,100],unit:'rec yds',opp:'pass',min:3},
  rec:{cat:'rec',k:'rec',steps:[2,3,4,5,6,7,8],unit:'receptions',opp:'pass',min:3},
  rushYds:{cat:'rush',k:'yds',steps:[20,30,40,50,60,70,80,100],unit:'rush yds',opp:'rush',min:3},
  passYds:{cat:'pass',k:'yds',steps:[150,175,200,225,250,275,300],unit:'pass yds',opp:'pass',min:10},
  passTd:{cat:'pass',k:'td',steps:[1,2],unit:'pass TD',opp:'pass',min:10},
};
function playerLegs(S,abbr,Opp,lg,gid){
  const out=[];
  const oppF=k=>Opp&&Opp.G?Math.max(-0.08,Math.min(0.08,0.5*((Opp.def[k]/(k==='pass'?lg.pass:lg.rush))-1))):0;
  for(const q of S.players){
    const pl=S.played(q); if(pl<4)continue;
    // only players who appeared in recent games (skip injured / released)
    const recent=q.log.slice(-2).some(Boolean); if(!recent)continue;
    for(const [key,M] of Object.entries(MILES)){
      const st=S.stat(q,M.cat); if(!st||st.g<4)continue;
      if(M.cat==='pass'&&st.per('a')<M.min)continue;
      if(M.cat!=='pass'&&st.per(M.cat==='rec'?'tgt':'car')<M.min)continue;
      const vals=st.last.map(x=>x?(x[M.k]||0):null).filter(x=>x!==null);
      const l5=vals.slice(-5);
      let best=null;
      const avgv=vals.reduce((x,y)=>x+y,0)/vals.length;
      for(const t of M.steps){
        if(t<0.6*avgv)continue; // skip trivially low lines
        const hit=vals.filter(v=>v>=t).length/vals.length, hit5=l5.filter(v=>v>=t).length/l5.length;
        if(hit>=0.7&&hit5>=0.6)best={t,hit,hit5,h:vals.filter(v=>v>=t).length};
      }
      if(!best)continue;
      const pe=Math.max(0.4,Math.min(0.92,(0.6*best.hit+0.4*best.hit5)*(1+oppF(M.opp))));
      out.push({game:gid,type:'PLY',team:abbr,player:q.name,label:`${pname(q)} ${best.t}+ ${M.unit}`,price:null,p:pe,
        why:`Hit ${best.h} of ${vals.length} games, ${Math.round(best.hit5*100)}% last ${l5.length}`+(Opp?`; opp allows ${Math.round(Opp.def[M.opp])} ${M.opp} yds/g`:'')});
    }
    // anytime TD
    const tg=S.tdGames(q), rate=tg/pl, l5g=q.log.slice(-5).filter(Boolean), l5r=l5g.length?l5g.filter(x=>((x.rush?.td||0)+(x.rec?.td||0))>0).length/l5g.length:0;
    if(rate>=0.5&&pl>=5){
      const pe=Math.min(0.8,0.6*rate+0.4*l5r);
      out.push({game:gid,type:'TD',team:abbr,player:q.name,label:`${pname(q)} anytime TD`,price:null,p:pe,
        why:`Scored in ${tg} of ${pl} games, ${Math.round(l5r*100)}% last ${l5g.length}`});
    }
  }
  return out;
}

/* ---------- player legs from real sportsbook prop lines ---------- */
const pname=q=>q.full&&q.full.length<=16?q.full:q.name;
const norm=s=>String(s||'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z]/g,'');
const PROPMAP={player_pass_yds:['pass','yds','pass yds','pass'],player_rush_yds:['rush','yds','rush yds','rush'],
  player_reception_yds:['rec','yds','rec yds','pass'],player_receptions:['rec','rec','receptions','pass'],player_pass_tds:['pass','td','pass TD','pass']};
function propLegs(S,abbr,Opp,lg,gid,props){
  const out=[];
  const oppF=k=>Opp&&Opp.G?Math.max(-0.08,Math.min(0.08,0.5*((Opp.def[k]/(k==='pass'?lg.pass:lg.rush))-1))):0;
  const byName=new Map(S.players.map(q=>[norm(q.full||q.name),q]));
  for(const pr of props){
    const q=byName.get(norm(pr.player)); if(!q)continue;
    if(!q.log.slice(-2).some(Boolean))continue;
    if(pr.mkt==='player_anytime_td'){
      const pl=S.played(q); if(pl<4||pr.yes==null)continue;
      const l5g=q.log.slice(-5).filter(Boolean),l5r=l5g.length?l5g.filter(x=>((x.rush?.td||0)+(x.rec?.td||0))>0).length/l5g.length:0;
      const pe=Math.min(0.85,0.6*S.tdGames(q)/pl+0.4*l5r);
      out.push({game:gid,type:'TD',team:abbr,player:q.name,label:`${pname(q)} anytime TD`,price:pr.yes,p:pe,fair:impl(pr.yes)*0.93,
        why:`Scored in ${S.tdGames(q)} of ${pl} games, ${Math.round(l5r*100)}% last ${l5g.length} · ${pr.book}`});
      continue;
    }
    const M=PROPMAP[pr.mkt]; if(!M||pr.point==null)continue;
    const st=S.stat(q,M[0]); if(!st||st.g<4)continue;
    const vals=st.last.map(x=>x?(x[M[1]]||0):null).filter(x=>x!==null), l5=vals.slice(-5);
    const ho=vals.filter(v=>v>pr.point).length, h5=l5.filter(v=>v>pr.point).length/l5.length;
    let po=(0.6*ho/vals.length+0.4*h5)*(1+oppF(M[3])); po=Math.max(0.05,Math.min(0.95,po));
    const io=impl(pr.over),iu=impl(pr.under); if(io==null||iu==null)continue;
    const fo=io/(io+iu);
    const over=po-fo>=(1-po)-(1-fo);
    const pe=over?po:1-po;
    out.push({game:gid,type:'PLY',team:abbr,player:q.name,label:`${pname(q)} ${over?'over':'under'} ${pr.point} ${M[2]}`,price:over?pr.over:pr.under,p:pe,fair:over?fo:1-fo,
      why:`${over?'Over':'Under'} in ${over?ho:vals.length-ho} of ${vals.length} games (avg ${st.per(M[1]).toFixed(1)}) · ${pr.book}`});
  }
  return out;
}

/* ---------- parlays ---------- */
function combine(legs){
  const p=legs.reduce((a,l)=>a*l.p,1);
  const priced=legs.every(l=>l.price!=null);
  const dec=priced?legs.reduce((a,l)=>a*amToDec(l.price),1):null;
  return {p,price:priced?decToAm(dec):null,fair:toAm(p)};
}
function pick(cands,n,opt){
  opt=opt||{};
  const used=new Set(), chosen=[];
  for(const l of cands){
    if(chosen.length>=n)break;
    const key=opt.sameGame?l.label:l.game;
    if(!opt.sameGame&&used.has(l.game))continue;
    if(opt.sameGame&&chosen.some(c=>c.player&&c.player===l.player))continue;
    if(chosen.some(c=>c.type===l.type&&c.game===l.game&&(c.type==='ML'||c.type==='SPR'||c.type==='TOT')))continue;
    chosen.push(l);used.add(l.game);void key;
  }
  return chosen.length===n?chosen:null;
}
function parlays(allLegs,opts){
  opts=opts||{};
  const fav=opts.fav||'DET';
  const out=[];
  const bySafe=allLegs.slice().sort((a,b)=>b.p-a.p);
  const gameMk=allLegs.filter(l=>l.type!=='PLY'&&l.type!=='TD');
  const byEdge=gameMk.filter(l=>l.edge>0.01&&l.p>=0.45).sort((a,b)=>b.edge-a.edge);
  const props=allLegs.filter(l=>l.type==='PLY'&&(l.price==null||l.edge>0)).sort((a,b)=>(b.p+b.edge)-(a.p+a.edge));
  const add=(name,desc,legs)=>{if(legs){const c=combine(legs);out.push({name,desc,legs,...c})}};
  add('Safest 3-leg','The three highest-probability legs, one per game',pick(bySafe.filter(l=>l.type!=='TD'),3));
  add('Model value 3-leg','Game lines where the model differs most from the odds',pick(byEdge,3));
  add('Player milestones 4-leg','Most consistent player stat lines, one per game',pick(props,4));
  const favLegs=allLegs.filter(l=>l.team===fav||(l.type==='TOT'&&l.label.includes(fav)));
  if(favLegs.length){
    const g=favLegs[0].game;
    const side=allLegs.filter(l=>l.game===g&&(l.type==='ML'||l.type==='SPR')).sort((a,b)=>(b.edge+b.p*0.2)-(a.edge+a.p*0.2))[0];
    const pp=allLegs.filter(l=>l.game===g&&l.team===fav&&(l.type==='PLY'||l.type==='TD')).sort((a,b)=>(b.p+b.edge)-(a.p+a.edge));
    const legs=[side,...pp].filter(Boolean);
    const sg=pick(legs,Math.min(4,legs.length),{sameGame:true});
    if(sg&&sg.length>=3)add('Lions same-game','Lions game: the side the model likes plus the most reliable Lions player lines. Same-game legs move together, so the real chance differs from the estimate.',sg);
  }
  add('Longshot 6-leg','Mix of the strongest value and consistency legs across six games',pick(bySafe.filter(l=>l.p>=0.55).sort((a,b)=>(b.p+2*b.edge)-(a.p+2*a.edge)),6));
  return out;
}

/* best bets for one game: the best side, the best total, then the strongest player legs */
function topLegs(legs,n){
  n=n||8;const sc=l=>l.p+l.edge;
  const side=legs.filter(l=>l.type==='ML'||l.type==='SPR').sort((a,b)=>b.edge-a.edge)[0];
  const tot=legs.filter(l=>l.type==='TOT').sort((a,b)=>b.edge-a.edge)[0];
  const pl=legs.filter(l=>l.type==='PLY'||l.type==='TD').sort((a,b)=>sc(b)-sc(a));
  return [side,tot,...pl].filter(Boolean).slice(0,n);
}
const api={topLegs,norm,propLegs,n,pair,impl,toAm,fmtAm,Phi,parseOdds,extract,season,league,project,gameLegs,playerLegs,parlays,combine};
if(typeof module!=='undefined'&&module.exports)module.exports=api; else root.Core=api;
})(typeof window!=='undefined'?window:globalThis);
