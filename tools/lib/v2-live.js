/* Live use of Model V2 in the data job: fits on the stored history and produces game totals and
   player milestone legs for upcoming games. ESPN data only. */
const fs=require('fs'),path=require('path');
const V2=require('./model-v2.js');
const Odds=require('../../app/src/main/assets/odds.js');

function load(dir){
  if(!dir||!fs.existsSync(path.join(dir,'games')))return null;
  const recs=fs.readdirSync(path.join(dir,'games')).filter(f=>/^\d{4}\.json$/.test(f)).flatMap(f=>JSON.parse(fs.readFileSync(path.join(dir,'games',f),'utf8')));
  const rd=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,'backtest',f),'utf8'))}catch(e){return null}};
  return {recs,validation:rd('validation.json'),resid:rd('v2-residuals.json')};
}
/* 2026-12-20 cutover: touchdown chances use the sportsbook's implied team total (tested on 2026 weeks 3-14 and 2025) */
const LIVE_TD={implied:1};
const impliedFor=(gm,isHome)=>{const o=gm?.odds;if(!o||o.homeLine==null||o.ou==null)return null;return isHome?o.ou/2-o.homeLine/2:o.ou/2+o.homeLine/2};
const centerOf=gm=>{const o=gm?.odds;return o&&o.homeLine!=null&&o.ou!=null?{margin:-o.homeLine,total:o.ou}:null};
function fitLive(H,season,week){
  const cfg={...(H.validation?.v2config||V2.DEFAULT),td:LIVE_TD};
  const fit=V2.fit(H.recs,{season,week,cutoff:Date.now()},cfg);
  if(H.resid?.margin?.length){fit.resid.margin=H.resid.margin;fit.resid.total=H.resid.total}
  return fit;
}
const STEPS={'rush.yds':[20,30,40,50,60,70,80,90,100,120],'rec.yds':[20,30,40,50,60,70,80,90,100,120],'rec.rec':[2,3,4,5,6,7,8,9],'pass.yds':[150,175,200,225,250,275,300,325]};
const UNIT={'rush.yds':'rush yds','rec.yds':'rec yds','rec.rec':'receptions','pass.yds':'pass yds'};
const ACTIVE_KEY={'rush.yds':'rushYds','rec.yds':'recYds','rec.rec':'rec','pass.yds':'passYds'};
const MIN_P=0.6; // a milestone is listed at the highest step the model gives at least this probability

/* player milestone legs for one team in one upcoming game */
const PROPSTAT={player_pass_yds:'pass.yds',player_rush_yds:'rush.yds',player_reception_yds:'rec.yds',player_receptions:'rec.rec'};
const normName=s=>String(s||'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z]/g,'');
/* a V2 leg at the sportsbook's own line: the side the model favours, with the real price; edge/EV recorded, shown only if validated */
function bookLeg(d,pr,base){
  const f=Odds.devig(pr.over,pr.under); if(!f)return null;
  const whole=Number.isInteger(pr.point), above=Math.floor(pr.point)+1;
  const pOver=d.pAtLeast(above), pPush=whole?Math.max(0,d.pAtLeast(pr.point)-pOver):0, pUnder=Math.max(0,1-pOver-pPush);
  const over=pOver>=pUnder, p=over?pOver:pUnder, price=over?pr.over:pr.under, fair=over?f.a:f.b;
  return {...base,kind:'market',rule:{stat:base.rule.stat,kind:over?'over':'under',line:pr.point},price,fair,p,model:p,push:pPush,edge:p-fair,ev:Odds.ev(price,p,pPush),book:pr.book,
    label:`${base.pfull} ${over?'over':'under'} ${pr.point} ${UNIT[base.rule.stat]}`,short:`${base.player} ${over?'o':'u'}${pr.point} ${UNIT[base.rule.stat]}`};
}
function playerLegs(fit,H,gm,team,opp,isHome,injuries,active,props){
  const book=new Map();for(const pr of props||[])book.set(pr.mkt+'|'+normName(pr.player),pr);
  const out=[], season=Math.max(...H.recs.map(r=>r.season));
  const mine=H.recs.filter(r=>r.abbr===team&&r.season===season).sort((a,b)=>new Date(a.date)-new Date(b.date));
  const last2=mine.slice(-2);
  const ids=new Set(last2.flatMap(r=>Object.keys(r.players||{})));
  const inj=new Map((injuries||[]).map(i=>[String(i.id),String(i.status||'')]));
  const rec={abbr:team,opp,home:isHome,neutral:!!gm.neutral,implied:impliedFor(gm,isHome)};
  for(const pid of ids){
    const st=inj.get(pid)||'';
    if(/^(out|doubtful|injured reserve|ir)/i.test(st))continue;           // ESPN designation, not inferred
    const games=mine.filter(r=>r.players?.[pid]);
    const meta=games[games.length-1].players[pid], full=meta.n, short=meta.s||full;
    const flags=[];if(/questionable/i.test(st))flags.push('questionable');
    for(const stat of Object.keys(STEPS)){
      if(active&&active[ACTIVE_KEY[stat]]!=='v2')continue;
      const [cat,k]=stat.split('.');
      const d=fit.player(rec,pid,cat,k==='rec'?'rec':k); if(!d)continue;
      // historical achievement rates, shown for reference
      const vals=games.map(r=>r.players[pid]?.[cat]?.[k]).filter(v=>v!=null);
      if(vals.length<3)continue;
      let best=null;for(const t of STEPS[stat]){const p=d.pAtLeast(t);if(p>=MIN_P)best={t,p}}
      const l5=vals.slice(-5), q=[...(d.quality||[]),...flags];
      const mkt=Object.keys(PROPSTAT).find(m=>PROPSTAT[m]===stat), pr=book.get(mkt+'|'+normName(full));
      if(pr&&pr.point!=null){const hv=vals.filter(v=>v>pr.point).length;
        const bl=bookLeg(d,pr,{game:gm.id,type:'PLY',team,player:short,pfull:full,pid,v:'v2',rule:{stat},mean:d.mean,median:d.median,sd:d.sd,p10:d.p10,p90:d.p90,n:vals.length,quality:q.length?q:null});
        if(bl){bl.hist={hit:bl.rule.kind==='over'?hv:vals.length-hv,n:vals.length,hit5:l5.filter(v=>bl.rule.kind==='over'?v>pr.point:v<pr.point).length,n5:l5.length};
          bl.why=`Proj ${Math.round(d.mean)} (${d.p10}–${d.p90}) · ${bl.rule.kind} in ${bl.hist.hit} of ${vals.length} · ${pr.book}`+(q.length?' · '+q.join(', '):'');out.push(bl);continue}}
      if(!best)continue;
      const hit=vals.filter(v=>v>=best.t).length, h5=l5.filter(v=>v>=best.t).length;
      out.push({game:gm.id,type:'PLY',team,player:short,pfull:full,pid,v:'v2',kind:'milestone',price:null,edge:null,ev:null,fair:null,
        rule:{stat,kind:'atLeast',line:best.t},label:`${full} ${best.t}+ ${UNIT[stat]}`,short:`${short} ${best.t}+ ${UNIT[stat]}`,
        p:best.p,model:best.p,mean:d.mean,median:d.median,sd:d.sd,p10:d.p10,p90:d.p90,n:vals.length,quality:q.length?q:null,
        hist:{hit,n:vals.length,hit5:h5,n5:l5.length},
        why:`Proj ${Math.round(d.mean)} (${d.p10}–${d.p90}) · hit ${hit} of ${vals.length}, ${h5} of last ${l5.length}`+(q.length?' · '+q.join(', '):'')});
    }
    if(!active||active.anytimeTD==='v2'){
      const p=fit.playerTD(rec,pid);
      const tp=book.get('player_anytime_td|'+normName(full));
      if(p!=null&&tp&&tp.yes!=null){ // one-sided price: no vig removal possible, so no fair/edge; EV recorded only
        const n=games.length, tg=games.filter(r=>{const x=r.players[pid];return ((x.rush?.td||0)+(x.rec?.td||0))>0}).length;
        out.push({game:gm.id,type:'TD',team,player:short,pfull:full,pid,v:'v2',kind:'market',price:tp.yes,edge:null,ev:Odds.ev(tp.yes,p,0),fair:null,book:tp.book,
          rule:{stat:'td',kind:'atLeast',line:1},label:`${full} anytime TD`,short:`${short} anytime TD`,p,model:p,n,
          quality:flags.length?flags:null,why:`Scored in ${tg} of ${n} games this season · ${tp.book}`+(flags.length?' · '+flags.join(', '):'')});
      }else if(p!=null&&p>=0.3){
        const n=games.length, tg=games.filter(r=>{const x=r.players[pid];return ((x.rush?.td||0)+(x.rec?.td||0))>0}).length;
        out.push({game:gm.id,type:'TD',team,player:short,pfull:full,pid,v:'v2',kind:'milestone',price:null,edge:null,ev:null,fair:null,
          rule:{stat:'td',kind:'atLeast',line:1},label:`${full} anytime TD`,short:`${short} anytime TD`,p,model:p,n,
          quality:flags.length?flags:null,why:`Scored in ${tg} of ${n} games this season`+(flags.length?' · '+flags.join(', '):'')});
      }
    }
  }
  return out;
}
/* V2 total for a game, and V2 probabilities for the priced total legs (blended with the no-vig market as in V1, provisional) */
function applyTotals(fit,gm,legs){
  const g=fit.game({abbr:gm.away,neutral:gm.neutral},{abbr:gm.home,neutral:gm.neutral}); if(!g)return null;
  for(const l of legs.filter(l=>l.type==='TOT')){
    const pOver=g.pOver(l.rule.line), pm=l.rule.kind==='over'?pOver:1-pOver;
    l.v='v2';l.model=pm;l.push=0;
    l.p=l.fair!=null?0.35*pm+0.65*l.fair:pm; l.edge=l.fair!=null?l.p-l.fair:null;
    l.ev=Odds.ev(l.price,l.p,0); l.why=`Proj. total ${g.total.toFixed(1)} (V2)`;
  }
  return g;
}
/* same-game combination from the joint simulation: best side (team to win, simulated) plus the player legs that
   maximize the simulated chance that everything hits. Offered only when that chance is >= minP (calibration is
   weak below ~20% in the backtest). Never priced: books quote same-game parlays themselves. */
function sameGame(Sim,sim,gm,legs,{maxLegs=4,minP=0.2,fav}={}){
  const pl=legs.filter(l=>l.v==='v2'&&(l.type==='PLY'||l.type==='TD')&&l.pid&&sim.stats[l.pid]).sort((a,b)=>b.p-a.p).slice(0,10);
  if(pl.length<2)return null;
  const winP=Sim.joint(sim,[{team:gm.home,rule:{stat:'margin',kind:'over',line:0}}],gm.home).p;
  const favTeam=winP>=0.5?gm.home:gm.away;
  const side={game:gm.id,type:'ML',team:favTeam,rule:{stat:'win',kind:'over',line:0},label:`${favTeam} to win`,price:null,kind:'milestone',v:'v2',
    p:winP>=0.5?winP:1-winP,why:`Simulated win chance ${Math.round((winP>=0.5?winP:1-winP)*100)}%`};
  const pref=fav&&[gm.home,gm.away].includes(fav)?fav:null;
  let best=null;
  const cand=pref?pl.filter(l=>l.team===pref).concat(pl.filter(l=>l.team!==pref)):pl;
  for(let i=0;i<cand.length;i++)for(let j=i+1;j<cand.length;j++){
    if(cand[i].pid===cand[j].pid)continue;
    for(const withSide of [true,false])for(let k=j+1;k<=cand.length;k++){
      const set=[...(withSide?[side]:[]),cand[i],cand[j],...(k<cand.length&&cand[k].pid!==cand[i].pid&&cand[k].pid!==cand[j].pid?[cand[k]]:[])];
      if(set.length<3||set.length>maxLegs)continue;
      if(pref&&set.filter(l=>l.team===pref).length<2)continue;
      const jt=Sim.joint(sim,set,gm.home); if(!jt||jt.p<minP)continue;
      const score=jt.p*Math.log(set.length+1); // prefer more legs at similar chance
      if(!best||score>best.score)best={score,set,jt};
    }
  }
  if(!best)return null;
  const indep=best.set.reduce((a,l)=>a*l.p,1);
  return {name:`${pref==='DET'?'Lions':gm.away+' @ '+gm.home} same-game`,desc:`Statistical combination from ${best.jt.n.toLocaleString()} simulated games (not a sportsbook quote). Treated as independent it would be ${Math.round(indep*100)}%.`,
    legs:best.set,p:best.jt.p,se:best.jt.se,price:null,fair:null,ev:null,evShow:false,sameGame:true,independentP:indep};
}
/* "Why this projection?" + scenario stress test for one V2 player milestone leg.
   Factor contributions = change in the projected mean when that factor is set to a neutral value
   (season-average share, team's season-average volume, league-average opponent, league-average efficiency). */
const CAT={'rush.yds':['rush','yds'],'rec.yds':['rec','yds'],'rec.rec':['rec','rec'],'pass.yds':['pass','yds']};
const NOUN={rush:['carries','rushing attempts','yards per carry'],rec:['targets','pass attempts','yards per catch'],pass:['attempts','pass attempts','yards per completion']};
function detail(fit,sim,gm,leg){
  const c=CAT[leg.rule.stat]; if(!c||leg.type!=='PLY')return null;
  const [cat,k]=c, isHome=leg.team===gm.home, rec={abbr:leg.team,opp:isHome?gm.away:gm.home,home:isHome,neutral:!!gm.neutral};
  const base=fit.player(rec,leg.pid,cat,k); if(!base)return null;
  const t=leg.rule.line, pB=base.pAtLeast(t), mB=base.mean, cx=fit.context(rec,leg.pid,cat), lg=fit.lg;
  const run=ov=>{const d=fit.player(rec,leg.pid,cat,k,ov);return d?{mean:d.mean,p:d.pAtLeast(t)}:null};
  const why=[];
  const add=(text,alt,stat)=>{if(!alt)return;const d=mB-alt.mean;if(Math.abs(d)<(k==='rec'?0.1:1))return;why.push({text,delta:d,stat})};
  const N=NOUN[cat];
  if(cx){
    add(`Recent share of team ${N[0]}: ${Math.round(cx.recentShare*100)}% (season ${Math.round(cx.seasonShare*100)}%)`,run({share:cx.seasonShare}),'share');
    const g=fit.game({abbr:gm.away,neutral:gm.neutral},{abbr:gm.home,neutral:gm.neutral}), vol=isHome?g.volume.home:g.volume.away;
    const key=cat==='rush'?'rushAtt':'passAtt';
    if(cx.teamAvg)add(`Projected team ${N[1]}: ${vol[key].toFixed(1)} (season avg ${cx.teamAvg.toFixed(1)})`,run({vol:{[key]:cx.teamAvg}}),'volume');
    const pct=Math.round((cx.oppFactor-1)*100);
    add(`${rec.opp} allows ${Math.abs(pct)}% ${pct>=0?'more':'fewer'} ${cat==='rush'?'yards per carry':'passing yards per attempt'} than average`,run({oppNeutral:true}),'opponent');
    if(cx.games<6)why.push({text:`Limited sample: ${cx.games} games with ${leg.team} this season widens the range`,delta:0,stat:'sample'});
    if(cx.cv>0.45)why.push({text:`Workload has been inconsistent (game-to-game variation ${Math.round(cx.cv*100)}%)`,delta:0,stat:'volatility'});
  }
  add(`Efficiency vs league average (${N[2]})`,run({effLeague:true}),'efficiency');
  why.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  // scenarios
  const scen=[];
  const sc=(name,r,kind)=>{if(r&&isFinite(r.p))scen.push({name,mean:r.mean,p:r.p,dp:r.p-pB,kind})};
  if(sim&&sim.stats[leg.pid]){
    const arr={'rush.yds':sim.stats[leg.pid].rushYds,'rec.yds':sim.stats[leg.pid].recYds,'rec.rec':sim.stats[leg.pid].rec,'pass.yds':sim.stats[leg.pid].passYds}[leg.rule.stat];
    // script effects are measured inside the simulation and applied as a change to the validated baseline
    const all=(()=>{let h=0,s=0;for(let i=0;i<sim.n;i++){s+=arr[i];if(arr[i]>=t)h++}return {p:h/sim.n,mean:s/sim.n}})();
    const cond=f=>{let n=0,h=0,s=0;for(let i=0;i<sim.n;i++){const m=isHome?sim.margin[i]:-sim.margin[i];if(f(m)){n++;s+=arr[i];if(arr[i]>=t)h++}}
      return n>=300?{p:Math.min(1,Math.max(0,pB+(h/n-all.p))),mean:mB+(s/n-all.mean),n}:null};
    sc(`${leg.team} wins by 14+`,cond(m=>m>=14),'script');sc(`${leg.team} wins by 7+`,cond(m=>m>=7),'script');
    sc(`${leg.team} loses by 7+`,cond(m=>m<=-7),'script');sc(`${leg.team} loses by 14+`,cond(m=>m<=-14),'script');
  }
  sc('Workload -20%',run({shareMult:0.8}),'workload');sc('Workload -10%',run({shareMult:0.9}),'workload');sc('Workload +10%',run({shareMult:1.1}),'workload');
  sc('Faster pace (+8% plays)',run({volMult:1.08}),'pace');sc('Slower pace (-8% plays)',run({volMult:0.92}),'pace');
  const step=k==='rec'?1:10;
  scen.push({name:`Line ${t-step}+`,mean:mB,p:base.pAtLeast(t-step),dp:base.pAtLeast(t-step)-pB,kind:'threshold'});
  scen.push({name:`Line ${t+step}+`,mean:mB,p:base.pAtLeast(t+step),dp:base.pAtLeast(t+step)-pB,kind:'threshold'});
  const nonT=scen.filter(x=>x.kind!=='threshold'), top=nonT.slice().sort((a,b)=>Math.abs(b.dp)-Math.abs(a.dp))[0];
  const w=(n)=>scen.find(x=>x.name===n);
  return {base:{mean:mB,median:base.median,p10:base.p10,p25:base.p25,p75:base.p75,p90:base.p90,sd:base.sd,p:pB},
    why,scen,mostInfluential:top?top.name:null,
    sensWorkload:w('Workload +10%')&&w('Workload -10%')?(w('Workload +10%').p-w('Workload -10%').p)/20:null,  // probability points per 1% workload
    sensScript:w(`${leg.team} wins by 14+`)&&w(`${leg.team} loses by 14+`)?w(`${leg.team} wins by 14+`).p-w(`${leg.team} loses by 14+`).p:null,
    scriptNote:'Game-script rows condition on the final margin in the simulation (halftime is not simulated).'};
}
/* ---------- daily parlays: best 3/5/10-leg combinations across one day's games ----------
   Candidates per game: anytime-TD for every player in the team's last two games (ESPN Out/Doubtful/IR skipped),
   and the V2 yardage/reception legs already shown for that game (book line when priced, milestone otherwise).
   One joint simulation per game gives each candidate a hit/miss vector, so same-game legs keep their correlation;
   different games are treated as independent. Legs are added greedily to maximise the joint chance. */
const hitOf=(v,r)=>v!=null&&(r.kind==='atLeast'?v>=r.line:r.kind==='over'?v>r.line:v<r.line);
function dailyCandidates(fit,H,gm,legs,injuries,Sim,tuples,n){
  const season=Math.max(...H.recs.map(r=>r.season)), td=[], yds=[];
  for(const [team,opp,isHome] of [[gm.away,gm.home,false],[gm.home,gm.away,true]]){
    const mine=H.recs.filter(r=>r.abbr===team&&r.season===season).sort((a,b)=>new Date(a.date)-new Date(b.date));
    const ids=new Set(mine.slice(-2).flatMap(r=>Object.keys(r.players||{})));
    const inj=new Map((injuries?.[team]||[]).map(i=>[String(i.id),String(i.status||'')]));
    const rec={abbr:team,opp,home:isHome,neutral:!!gm.neutral,implied:impliedFor(gm,isHome)};
    for(const pid of ids){
      const st=inj.get(pid)||''; if(/^(out|doubtful|injured reserve|ir)/i.test(st))continue;
      const p=fit.playerTD(rec,pid); if(p==null||p<0.12)continue;
      const priced=legs.find(l=>l.type==='TD'&&l.pid===pid&&l.price!=null);
      const meta=mine.filter(r=>r.players?.[pid]).pop().players[pid], full=meta.n, short=meta.s||full;
      td.push(priced?{...priced}:{game:gm.id,type:'TD',team,player:short,pfull:full,pid,v:'v2',kind:'milestone',price:null,rule:{stat:'td',kind:'atLeast',line:1},
        label:`${full} anytime TD`,short:`${short} anytime TD`,p,model:p,quality:/questionable/i.test(st)?['questionable']:null});
    }
  }
  for(const l of legs)if(l.v==='v2'&&l.type==='PLY'&&l.pid&&l.rule)yds.push({...l});
  const pids=[...new Set([...td,...yds].map(l=>l.pid))];
  const params=(team,opp,isHome)=>pids.filter(pid=>[...td,...yds].some(l=>l.pid===pid&&l.team===team)).map(pid=>fit.playerParams({abbr:team,opp,home:isHome,neutral:!!gm.neutral},pid)).filter(Boolean);
  const sim=Sim.simulateGame({center:centerOf(gm),fit,gameId:gm.id+':daily',home:gm.home,away:gm.away,neutral:gm.neutral,players:{home:params(gm.home,gm.away,true),away:params(gm.away,gm.home,false)},tuples,n});
  if(!sim)return null;
  const vec=l=>{if(!sim.stats[l.pid])return null;const h=new Uint8Array(sim.n);for(let i=0;i<sim.n;i++)h[i]=hitOf(Sim.legValue(sim,l,i,gm.home),l.rule)?1:0;return h};
  const pack=L=>L.map(l=>({leg:l,hits:vec(l)})).filter(x=>x.hits);
  return {gid:gm.id,n:sim.n,td:pack(td),yds:pack(yds)};
}
function greedyParlay(cands,maxLegs){
  const pool=cands.slice().sort((a,b)=>b.leg.p-a.leg.p).slice(0,60), n=pool[0]?.n;
  const chosen=[], usedPlayer=new Set(), cur=new Map(), pG=new Map(), steps=[];
  const count=(a,b)=>{let c=0;if(a){for(let i=0;i<b.length;i++)c+=a[i]&b[i]}else{for(let i=0;i<b.length;i++)c+=b[i]}return c};
  for(let k=0;k<maxLegs;k++){
    let best=null;
    const others=g=>{let p=1;for(const [gg,v] of pG)if(gg!==g)p*=v;return p};
    for(const c of pool){
      if(chosen.includes(c)||usedPlayer.has(c.leg.pid))continue;
      const g=c.leg.game, pg=count(cur.get(g),c.hits)/c.n, tot=pg*others(g);
      if(!best||tot>best.tot)best={c,pg,tot};
    }
    if(!best||best.tot<=0)break;
    const g=best.c.leg.game, prev=cur.get(g), next=new Uint8Array(best.c.hits.length);
    for(let i=0;i<next.length;i++)next[i]=(prev?prev[i]:1)&best.c.hits[i];
    cur.set(g,next);pG.set(g,best.pg);chosen.push(best.c);usedPlayer.add(best.c.leg.pid);
    let rel=0;for(const v of pG.values())rel+=(1-v)/(Math.max(v,1/n)*n);   // binomial simulation error, combined across games
    steps.push({p:best.tot,se:best.tot*Math.sqrt(rel)});
  }
  return {chosen,steps};
}
function dailyParlays(gameCands,sizes){
  sizes=sizes||[3,5,10];
  const out={};
  for(const set of ['td','yds']){
    const all=gameCands.filter(Boolean).flatMap(g=>g[set].map(x=>({...x,n:g.n})));
    const {chosen,steps}=greedyParlay(all,Math.max(...sizes));
    out[set]=sizes.filter(k=>steps.length>=k).map(k=>{
      const legs=chosen.slice(0,k).map(x=>x.leg), st=steps[k-1];
      const games=new Set(legs.map(l=>l.game)), allPriced=legs.every(l=>l.price!=null), sameGame=games.size<legs.length;
      return {size:k,p:st.p,se:st.se,games:games.size,sameGame,
        price:allPriced&&!sameGame?Odds.parlayPrice(legs.map(l=>l.price)):null,
        priceNote:!allPriced?'some legs have no sportsbook line':sameGame?'books price same-game legs together; not quoted':null,
        fair:st.p>0?Odds.decimalToAmerican(1/st.p):null,
        legs:legs.map(l=>({game:l.game,type:l.type,team:l.team,pid:l.pid,label:l.label,short:l.short,p:l.p,price:l.price??null,kind:l.kind,book:l.book||null,rule:l.rule,quality:l.quality||null}))};
    });
  }
  return out;
}

module.exports={LIVE_TD,impliedFor,dailyCandidates,dailyParlays,greedyParlay,bookLeg,load,fitLive,playerLegs,applyTotals,sameGame,detail};
