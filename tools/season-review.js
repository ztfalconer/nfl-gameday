/* Season-to-date replay of the frozen live model (review only; writes nothing the app reads).
   For each completed week of the current season, the model is fitted on games dated before that week's first
   kickoff and the app's own pick logic is replayed, then graded against the box scores.
   No historical player-prop prices exist for this season, so player legs are graded on hit rate / calibration
   only; game lines are graded at ESPN's recorded DraftKings closing prices.
   Usage: node tools/season-review.js <history-dir> [season] > review.json */
const fs=require('fs');
const Core=require('../app/src/main/assets/core.js'), Odds=require('../app/src/main/assets/odds.js');
const V2=require('./lib/model-v2.js'), Sim=require('./lib/sim.js'), Live=require('./lib/v2-live.js');
const H0=Live.load(process.argv[2]||'history-out');
const SEASON=+(process.argv[3]||Math.max(...H0.recs.map(r=>r.season)));
const cfg=H0.validation?.v2config||V2.DEFAULT, active=H0.validation?.activeModel||{}, W_ADJ=0.35, SIM_N=+(process.env.SIM_N||10000);
const toV1=r=>{const side=t=>({yds:t?.yds||0,pass:t?.passYds||0,rush:t?.rushYds||0,fd:t?.fd||0,tdc:t?.d3c||0,tda:t?.d3a||0,to:t?.to||0,sacked:t?.sacks||0,pen:t?.penYds||0,top:t?.top||0});
  return {id:r.gid,date:r.date,week:r.week,home:r.home,opp:r.opp,pf:r.pf,pa:r.pa,line:r.market?.line??null,ou:r.market?.ou??null,team:side(r.t),allowed:side(r.o),players:{}}};
const etDay=d=>new Date(new Date(d).getTime()-5*3600e3).toISOString().slice(0,10);
const S=H0.recs.filter(r=>r.season===SEASON&&r.stype===2);
const weeks=[...new Set(S.map(r=>r.week))].sort((a,b)=>a-b).filter(w=>w>=3);
const out={season:SEASON,weeks:[],game:[],td:[],yds:[],parlays:[]};
const tdOf=p=>p?((p.rush?.td||0)+(p.rec?.td||0)):null;
for(const w of weeks){
  const games=S.filter(r=>r.week===w); if(!games.length||games.some(r=>r.pf==null))continue;
  const cutoff=Math.min(...games.map(r=>+new Date(r.date)));
  const prior=H0.recs.filter(r=>+new Date(r.date)<cutoff);
  const H={...H0,recs:prior};
  const fit=V2.fit(prior,{season:SEASON,week:w,cutoff},cfg); fit.resid.margin=H0.resid.margin;fit.resid.total=H0.resid.total;
  // V1 season stats (this season only), as the live app serves spread / winner with V1
  const byTeam={};for(const r of prior.filter(r=>r.season===SEASON))(byTeam[r.abbr]=byTeam[r.abbr]||[]).push(toV1(r));
  const sv={};for(const [k,v] of Object.entries(byTeam))sv[k]=Core.season(v);const lg=Core.league(sv);
  const days={};for(const r of games.filter(r=>r.home))days[etDay(r.date)]=(days[etDay(r.date)]||0)+1;
  const pday=Object.entries(days).sort((a,b)=>b[1]-a[1])[0][0];
  const cands=[];
  for(const home of games.filter(r=>r.home)){
    const away=games.find(r=>r.gid===home.gid&&!r.home); if(!away)continue;
    const gm={id:home.gid,home:home.abbr,away:away.abbr,neutral:home.neutral,date:home.date};
    const margin=home.pf-home.pa,total=home.pf+home.pa, mk=home.market;
    // ---- game lines at the DraftKings close
    const A=sv[away.abbr],Hh=sv[home.abbr], p1=A&&Hh&&A.G>=2&&Hh.G>=2?Core.project(A,Hh,lg):null, g2=fit.game({abbr:away.abbr,neutral:home.neutral},{abbr:home.abbr,neutral:home.neutral});
    const bet=(market,pHomeSide,pxA,pxB,resA)=>{ // side A = home / over
      const f=Odds.devig(pxA,pxB); if(!f||pHomeSide==null)return;
      for(const [p,fair,px,res] of [[pHomeSide,f.a,pxA,resA],[1-pHomeSide,f.b,pxB,resA==='push'?'push':resA==='win'?'loss':'win']]){
        if(p<0.5)continue; const dec=Odds.americanToDecimal(px), adj=W_ADJ*p+(1-W_ADJ)*fair;
        out.game.push({w,gid:home.gid,market,p,adj,fair,price:px,evRaw:p*dec-1,evAdj:adj*dec-1,res,pnl:res==='win'?100*(dec-1):res==='loss'?-100:0});
      }};
    if(mk){
      const spM=active.spread==='v2'?g2?.margin:p1?.margin;
      if(mk.line!=null&&spM!=null)bet('Spread',active.spread==='v2'?g2.pCover(mk.line):Core.Phi((spM+mk.line)/13.5),mk.linePx,mk.linePxOpp,Odds.settle(margin,'over',-mk.line));
      if(mk.ml!=null&&p1&&margin!==0)bet('Moneyline',active.winner==='v2'?g2.pHome:p1.pHome,mk.ml,mk.mlOpp,margin>0?'win':'loss');
      if(mk.ou!=null&&g2)bet('Total',active.total==='v1'&&p1?1-Core.Phi((mk.ou-p1.total)/10.5):g2.pOver(mk.ou),mk.overPx,mk.underPx,Odds.settle(total,'over',mk.ou));
    }
    // ---- player legs exactly as the app builds them (no injury feed for past weeks: players who did not play are voided, as books do)
    let legs=[];try{legs=[...Live.playerLegs(fit,H,gm,gm.away,gm.home,false,[],active,null),...Live.playerLegs(fit,H,gm,gm.home,gm.away,true,[],active,null)]}catch(e){}
    let c=null;try{c=Live.dailyCandidates(fit,H,gm,legs,{},Sim,H0.resid.tuples,SIM_N)}catch(e){}
    if(!c)continue;
    const played=r=>r.players||{}, actual=pid=>played(home)[pid]||played(away)[pid];
    const keep=x=>!!actual(x.leg.pid);
    c.td=c.td.filter(keep);c.yds=c.yds.filter(keep);
    for(const x of c.td){const l=x.leg;out.td.push({w,gid:gm.id,team:l.team,label:l.label,p:l.p,y:tdOf(actual(l.pid))>0?1:0})}
    for(const x of c.yds){const l=x.leg,[cat,k]=l.rule.stat.split('.'),v=actual(l.pid)?.[cat]?.[k]??0;
      out.yds.push({w,gid:gm.id,label:l.label,stat:l.rule.stat,p:l.p,y:(l.rule.kind==='atLeast'?v>=l.rule.line:l.rule.kind==='over'?v>l.rule.line:v<l.rule.line)?1:0})}
    if(etDay(home.date)===pday)cands.push(c);
  }
  // ---- the daily parlay page for that week's main day
  const dp=Live.dailyParlays(cands,[3,5,10]);
  for(const set of ['td','yds'])for(const P of dp[set]){
    const hit=P.legs.every(l=>{const r=out[set].find(o=>o.gid===l.game&&o.label===l.label);return r&&r.y===1});
    out.parlays.push({w,day:pday,set,size:P.size,p:P.p,hit:hit?1:0,legs:P.legs.map(l=>{const r=out[set].find(o=>o.gid===l.game&&o.label===l.label);return `${l.label} (${Math.round(l.p*100)}%)${r?.y?' ✓':' ✗'}`})});
  }
  out.weeks.push({w,day:pday,games:games.length/2});
  process.stderr.write(`week ${w} done\n`);
}
console.log(JSON.stringify(out));
