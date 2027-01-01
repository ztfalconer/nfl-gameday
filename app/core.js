/* Shared stats + betting model. Runs on the TV (browser) and in the GitHub data job (Node).
   - extract(): one game's ESPN summary -> compact record for one team
   - season(): a team's game records -> season aggregates (used by the season screen)
   - project(): matchup projection from two teams' seasons
   - legs() / parlays(): suggested bets for a slate of games
   Model numbers are simple statistical estimates, not guarantees. */
(function(root){
const Odds=(typeof module!=='undefined'&&module.exports)?require('./odds.js'):root.Odds;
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
    mlHome:null,mlAway:null,homeSpreadPx:null,awaySpreadPx:null,overPx:null,underPx:null,provider:o.provider?.name||''};
  const m=/^([A-Z]{2,4})\s+([+-]?\d+(\.\d+)?)$/.exec(out.details);
  if(m)out.homeLine=m[1]===homeAbbr?+m[2]:-(+m[2]);
  else if(/^(EVEN|PK|PICK)/i.test(out.details))out.homeLine=0;
  else if(o.spread!=null)out.homeLine=n(o.spread);
  const ml=x=>Odds.toNum(x?.moneyLine??x?.moneyline);
  out.mlHome=ml(o.homeTeamOdds);out.mlAway=ml(o.awayTeamOdds);
  const sp=x=>Odds.toNum(x?.spreadOdds);
  out.homeSpreadPx=sp(o.homeTeamOdds);out.awaySpreadPx=sp(o.awayTeamOdds);
  out.overPx=Odds.toNum(o.overOdds);out.underPx=Odds.toNum(o.underOdds);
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
  const dv=(x,y)=>Odds.devig(x,y); // null unless both prices exist
  const sl=l=>(l>0?'+':'')+l;
  // probability of landing exactly on a whole-number line (normal approximation, V1)
  const pushP=(mean,line,sd)=>Number.isInteger(line)?Phi((line+0.5-mean)/sd)-Phi((line-0.5-mean)/sd):0;
  // moneyline (a tie is possible but rare; V1 ignores it)
  if(o&&(o.mlHome!=null||o.mlAway!=null)){
    const f=dv(o.mlHome,o.mlAway);
    [[p.pHome,o.mlHome,f&&f.a,gm.home],[1-p.pHome,o.mlAway,f&&f.b,gm.away]].forEach(([pm,ml,fi,tm])=>{
      if(ml==null)return;
      out.push({game:gm.id,type:'ML',team:tm,rule:{stat:'win',kind:'over',line:0},label:`${tm} moneyline`,price:ml,p:pm,fair:fi,push:0,
        why:`Model win ${Math.round(pm*100)}%`+(fi!=null?` vs ${Math.round(fi*100)}% no-vig market`:'; other side not posted')});
    });
  }
  // spread: home covers when margin + line > 0
  if(o&&o.homeLine!=null){
    const L=o.homeLine, pu=pushP(-p.margin,L,SD_MARGIN); // margin = -L is a push
    const pHomeCover=Phi((p.margin+L)/SD_MARGIN)-pu/2, pAwayCover=1-pHomeCover-pu;
    const f=dv(o.homeSpreadPx,o.awaySpreadPx);
    if(o.homeSpreadPx!=null)out.push({game:gm.id,type:'SPR',team:gm.home,rule:{stat:'margin',kind:'over',line:-L},label:`${gm.home} ${sl(L)}`,price:o.homeSpreadPx,p:pHomeCover,push:pu,fair:f&&f.a,
      why:`Proj. ${gm.home} by ${p.margin.toFixed(1)}; ATS ${H.ats.join('-')}`});
    if(o.awaySpreadPx!=null)out.push({game:gm.id,type:'SPR',team:gm.away,rule:{stat:'margin',kind:'over',line:L},label:`${gm.away} ${sl(-L)}`,price:o.awaySpreadPx,p:pAwayCover,push:pu,fair:f&&f.b,
      why:`Proj. ${gm.away} ${p.margin<0?'by '+(-p.margin).toFixed(1):'within '+p.margin.toFixed(1)}; ATS ${A.ats.join('-')}`});
  }
  // total
  if(o&&o.ou!=null){
    const pu=pushP(p.total,o.ou,SD_TOTAL);
    const po=1-Phi((o.ou-p.total)/SD_TOTAL)-pu/2, pun=1-po-pu;
    const f=dv(o.overPx,o.underPx);
    if(o.overPx!=null)out.push({game:gm.id,type:'TOT',rule:{stat:'total',kind:'over',line:o.ou},label:`${gm.away}/${gm.home} over ${o.ou}`,price:o.overPx,p:po,push:pu,fair:f&&f.a,
      why:`Proj. total ${p.total.toFixed(1)}; O/U ${A.ou[0]}-${A.ou[1]} & ${H.ou[0]}-${H.ou[1]}`});
    if(o.underPx!=null)out.push({game:gm.id,type:'TOT',rule:{stat:'total',kind:'under',line:o.ou},label:`${gm.away}/${gm.home} under ${o.ou}`,price:o.underPx,p:pun,push:pu,fair:f&&f.b,
      why:`Proj. total ${p.total.toFixed(1)}; avg game ${((A.tot+H.tot)/2).toFixed(1)}`});
  }
  // player milestones for both teams
  [[A,gm.away,H],[H,gm.home,A]].forEach(([S,abbr,Opp])=>out.push(...(props&&props.length?propLegs(S,abbr,Opp,lg,gm.id,props):playerLegs(S,abbr,Opp,lg,gm.id))));
  return out.map(calibrate);
}
/* Season hit rates and simple projections overstate certainty, so each estimate is
   blended with the sportsbook's own (no-vig) probability where one exists. */
const W_GAME=0.35, W_PROP=0.45; // V1 blend weights, kept as the benchmark
function calibrate(l){
  if(l.pfull&&l.player&&l.pfull!==l.player)l.short=l.label.replace(l.pfull,l.player);
  l.model=l.p; l.v='v1';
  l.kind=l.price!=null?'market':'milestone';
  if(l.kind==='milestone'){ // statistical milestone: no price, no edge, no EV
    l.p=0.8*l.p+0.2*0.5; l.edge=null; l.ev=null; l.fair=null; return l;
  }
  // blend toward the no-vig market only when both sides were posted
  if(l.fair!=null){const w=(l.type==='PLY'||l.type==='TD')?W_PROP:W_GAME;l.p=w*l.p+(1-w)*l.fair;l.edge=l.p-l.fair}
  else l.edge=null;
  l.ev=Odds.ev(l.price,l.p,l.push||0);           // per 1 unit staked
  l.breakEven=Odds.breakEven(l.price,l.push||0);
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
      out.push({game:gid,type:'PLY',team:abbr,player:q.name,pid:q.id,rule:{stat:M.cat+'.'+M.k,kind:'atLeast',line:best.t},pfull:pname(q),label:`${pname(q)} ${best.t}+ ${M.unit}`,price:null,p:pe,
        why:`Hit ${best.h} of ${vals.length} games, ${Math.round(best.hit5*100)}% last ${l5.length}`+(Opp?`; opp allows ${Math.round(Opp.def[M.opp])} ${M.opp} yds/g`:'')});
    }
    // anytime TD
    const tg=S.tdGames(q), rate=tg/pl, l5g=q.log.slice(-5).filter(Boolean), l5r=l5g.length?l5g.filter(x=>((x.rush?.td||0)+(x.rec?.td||0))>0).length/l5g.length:0;
    if(rate>=0.5&&pl>=5){
      const pe=Math.min(0.8,0.6*rate+0.4*l5r);
      out.push({game:gid,type:'TD',team:abbr,player:q.name,pid:q.id,rule:{stat:'td',kind:'atLeast',line:1},pfull:pname(q),label:`${pname(q)} anytime TD`,price:null,p:pe,
        why:`Scored in ${tg} of ${pl} games, ${Math.round(l5r*100)}% last ${l5g.length}`});
    }
  }
  return out;
}

/* ---------- player legs from real sportsbook prop lines ---------- */
const pname=q=>q.full||q.name;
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
      out.push({game:gid,type:'TD',team:abbr,player:q.name,pid:q.id,rule:{stat:'td',kind:'atLeast',line:1},pfull:pname(q),label:`${pname(q)} anytime TD`,price:pr.yes,p:pe,fair:null,
        why:`Scored in ${S.tdGames(q)} of ${pl} games, ${Math.round(l5r*100)}% last ${l5g.length} · ${pr.book}`});
      continue;
    }
    const M=PROPMAP[pr.mkt]; if(!M||pr.point==null)continue;
    const st=S.stat(q,M[0]); if(!st||st.g<4)continue;
    const vals=st.last.map(x=>x?(x[M[1]]||0):null).filter(x=>x!==null), l5=vals.slice(-5);
    // sportsbook rules: over X.5 wins at >= X+1; over a whole number pushes when exactly equal
    const S1=Odds.probsFromSamples(vals,'over',pr.point), S5=Odds.probsFromSamples(l5,'over',pr.point);
    const ho=vals.filter(v=>v>pr.point).length;
    let po=(0.6*S1.win+0.4*S5.win)*(1+oppF(M[3])); po=Math.max(0.05,Math.min(0.95,po)); // V1 caps kept for the benchmark
    const pu=0.6*S1.push+0.4*S5.push;
    const f=Odds.devig(pr.over,pr.under); if(!f)continue;
    const over=po-f.a>=(1-po-pu)-f.b;
    const pe=over?po:1-po-pu;
    out.push({game:gid,type:'PLY',team:abbr,player:q.name,pid:q.id,rule:{stat:M[0]+'.'+M[1],kind:over?'over':'under',line:pr.point},pfull:pname(q),label:`${pname(q)} ${over?'over':'under'} ${pr.point} ${M[2]}`,price:over?pr.over:pr.under,p:pe,push:pu,fair:over?f.a:f.b,
      why:`${over?'Over':'Under'} in ${over?ho:vals.length-ho} of ${vals.length} games (avg ${st.per(M[1]).toFixed(1)}) · ${pr.book}`});
  }
  return out;
}

/* ---------- parlays ---------- */
function pick(cands,n,opt){
  opt=opt||{}; const per=opt.perGame||1;
  const cnt={}, chosen=[];
  for(const l of cands){
    if(chosen.length>=n)break;
    if(!opt.sameGame&&(cnt[l.game]||0)>=per)continue;
    if(l.player&&chosen.some(c=>c.player===l.player))continue;
    if((l.type==='ML'||l.type==='SPR'||l.type==='TOT')&&chosen.some(c=>c.game===l.game&&(c.type===l.type||(c.type!=='TOT'&&l.type!=='TOT'&&c.type!=='PLY'&&c.type!=='TD'))))continue;
    chosen.push(l);cnt[l.game]=(cnt[l.game]||0)+1;
  }
  return chosen.length===n?chosen:null;
}
function parlays(allLegs,opts){
  opts=opts||{};
  const out=[], G=new Set(allLegs.map(l=>l.game)).size;
  if(!G)return out;
  const add=(name,desc,legs)=>{if(legs){const c=combine(legs);out.push({name,desc,legs,...c})}};
  const per=G>=3?1:2;
  const n3=Math.min(3,G*per);
  // 1) highest estimated probability (statistical; milestones allowed)
  const byProb=allLegs.filter(l=>l.type!=='TD').slice().sort((a,b)=>b.p-a.p);
  if(n3>=2)add(`Highest-probability ${n3}-leg`,'The legs with the highest estimated chance'+(per===1?', one per game':' from the games left'),pick(byProb,n3,{perGame:per}));
  // 2) largest disagreement with a no-vig market (needs both sides of each market)
  const byDis=allLegs.filter(l=>l.kind==='market'&&l.edge!=null&&l.edge>0.01&&l.p>=0.45).sort((a,b)=>b.edge-a.edge);
  if(n3>=2)add(`Model vs market ${n3}-leg`,'Priced lines where the model differs most from the no-vig market',pick(byDis,n3,{perGame:per}));
  // 3) player lines: priced props when available, otherwise statistical milestones
  const np=Math.min(4,G*(G>=4?1:2));
  const priced=allLegs.filter(l=>(l.type==='PLY'||l.type==='TD')&&l.kind==='market'&&l.edge!=null&&l.edge>0).sort((a,b)=>b.p-a.p);
  const miles=allLegs.filter(l=>l.type==='PLY'&&l.kind==='milestone').sort((a,b)=>b.p-a.p);
  const pl=priced.length>=np?priced:miles;
  if(np>=2)add(pl===priced?`Player lines ${np}-leg`:`Player milestones ${np}-leg`,(pl===priced?'Priced player lines with the highest estimated chance':'Statistical milestones (no sportsbook price)')+(G>=4?', one per game':''),pick(pl,np,{perGame:G>=4?1:2}));
  if(G>=6)add('Six-game combination','Highest-probability priced legs across six different games',pick(allLegs.filter(l=>l.kind==='market').sort((a,b)=>b.p-a.p),6));
  // Same-game combinations need a joint simulation of the game; they are left out until that model exists.
  return out;
}
/* combined probability across DIFFERENT games assumes the games are independent.
   A combined price is shown only when every leg has a real price and no two legs share a game. */
function combine(legs){
  const p=legs.reduce((a,l)=>a*l.p,1);
  const games=new Set(legs.map(l=>l.game));
  const priceable=games.size===legs.length&&legs.every(l=>l.price!=null);
  const price=priceable?Odds.parlayPrice(legs.map(l=>l.price)):null;
  return {p,price,fair:p>0&&p<1?Odds.decimalToAmerican(1/p):null,ev:price!=null?Odds.ev(price,p,0):null,
    evShow:price!=null&&legs.every(l=>l.evShow),independent:true};
}

/* best bets for one game, with selectable ordering:
   prob = highest estimated probability, ev = highest estimated EV (priced + validated only),
   disagree = largest difference from the no-vig market, uncertainty = lowest projection uncertainty */
const SORTS={
  prob:(a,b)=>b.p-a.p,
  ev:(a,b)=>((b.evShow?b.ev:-9)-(a.evShow?a.ev:-9))||(b.p-a.p),
  disagree:(a,b)=>((b.edge==null?-1:Math.abs(b.edge))-(a.edge==null?-1:Math.abs(a.edge)))||(b.p-a.p),
  uncertainty:(a,b)=>((a.sd??9e9)-(b.sd??9e9))||(b.p-a.p),
};
function topLegs(legs,n,mode){
  n=n||8;const cmp=SORTS[mode||'prob']||SORTS.prob;
  return legs.slice().sort(cmp).slice(0,n);
}
const api={SORTS,topLegs,norm,propLegs,n,pair,impl,toAm,fmtAm,Phi,parseOdds,extract,season,league,project,gameLegs,playerLegs,parlays,combine};
if(typeof module!=='undefined'&&module.exports)module.exports=api; else root.Core=api;
})(typeof window!=='undefined'?window:globalThis);
