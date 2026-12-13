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
function fitLive(H,season,week){
  const cfg=H.validation?.v2config||V2.DEFAULT;
  const fit=V2.fit(H.recs,{season,week,cutoff:Date.now()},cfg);
  if(H.resid?.margin?.length){fit.resid.margin=H.resid.margin;fit.resid.total=H.resid.total}
  return fit;
}
const STEPS={'rush.yds':[20,30,40,50,60,70,80,90,100,120],'rec.yds':[20,30,40,50,60,70,80,90,100,120],'rec.rec':[2,3,4,5,6,7,8,9],'pass.yds':[150,175,200,225,250,275,300,325]};
const UNIT={'rush.yds':'rush yds','rec.yds':'rec yds','rec.rec':'receptions','pass.yds':'pass yds'};
const ACTIVE_KEY={'rush.yds':'rushYds','rec.yds':'recYds','rec.rec':'rec','pass.yds':'passYds'};
const MIN_P=0.6; // a milestone is listed at the highest step the model gives at least this probability

/* player milestone legs for one team in one upcoming game */
function playerLegs(fit,H,gm,team,opp,isHome,injuries,active){
  const out=[], season=Math.max(...H.recs.map(r=>r.season));
  const mine=H.recs.filter(r=>r.abbr===team&&r.season===season).sort((a,b)=>new Date(a.date)-new Date(b.date));
  const last2=mine.slice(-2);
  const ids=new Set(last2.flatMap(r=>Object.keys(r.players||{})));
  const inj=new Map((injuries||[]).map(i=>[String(i.id),String(i.status||'')]));
  const rec={abbr:team,opp,home:isHome,neutral:!!gm.neutral};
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
      if(!best)continue;
      const hit=vals.filter(v=>v>=best.t).length, l5=vals.slice(-5), h5=l5.filter(v=>v>=best.t).length;
      const q=[...(d.quality||[]),...flags];
      out.push({game:gm.id,type:'PLY',team,player:short,pfull:full,pid,v:'v2',kind:'milestone',price:null,edge:null,ev:null,fair:null,
        rule:{stat,kind:'atLeast',line:best.t},label:`${full} ${best.t}+ ${UNIT[stat]}`,short:`${short} ${best.t}+ ${UNIT[stat]}`,
        p:best.p,model:best.p,mean:d.mean,median:d.median,sd:d.sd,p10:d.p10,p90:d.p90,n:vals.length,quality:q.length?q:null,
        hist:{hit,n:vals.length,hit5:h5,n5:l5.length},
        why:`Proj ${Math.round(d.mean)} (${d.p10}–${d.p90}) · hit ${hit} of ${vals.length}, ${h5} of last ${l5.length}`+(q.length?' · '+q.join(', '):'')});
    }
    if(!active||active.anytimeTD==='v2'){
      const p=fit.playerTD(rec,pid);
      if(p!=null&&p>=0.3){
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
module.exports={load,fitLive,playerLegs,applyTotals,sameGame};
