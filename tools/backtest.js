/* Walk-forward backtest. For every week of every stored season, predictions use only games dated
   before that week's first kickoff, then are scored against the actual results.
   Models compared: baseline (season averages), V1 (current production model), market (ESPN-recorded
   line, where one exists), and V2 (when tools/lib/model-v2.js is present).
   Seasons before HOLDOUT_FROM are for tuning; HOLDOUT_FROM up to FRESH_FROM is the holdout used for model choice;
   FRESH_FROM (default 2026 week 15) onward is a fresh test that no model choice or setting may use.
   Usage: node tools/backtest.js <history-dir>   -> <history-dir>/backtest/{results.json,summary.md,validation.json} */
const fs=require('fs'),path=require('path');
const Core=require('../app/src/main/assets/core.js');
const Odds=require('../app/src/main/assets/odds.js');
let V2=null,Sim=null;try{V2=require('./lib/model-v2.js');Sim=require('./lib/sim.js')}catch(e){}
const DIR=process.argv[2]||'history-out';
const MIN_WEEK=3; // the first weeks of a season have too little current-season data for V1

/* ---------- load ---------- */
const files=fs.readdirSync(path.join(DIR,'games')).filter(f=>/^\d{4}\.json$/.test(f)).sort();
const all=files.flatMap(f=>JSON.parse(fs.readFileSync(path.join(DIR,'games',f),'utf8')));
const seasons=[...new Set(all.map(r=>r.season))].sort();
const Y=Math.max(...seasons), HOLDOUT_FROM=+(process.env.HOLDOUT_FROM||Y-1);
const [FRESH_S,FRESH_W]=String(process.env.FRESH_FROM||'2026-15').split('-').map(Number);
console.log(`backtest: ${all.length/2} games, seasons ${seasons.join(',')}, holdout from ${HOLDOUT_FROM}`);

/* derived record -> the shape core.js (V1) expects */
function toV1(r){
  const side=t=>({yds:t?.yds||0,pass:t?.passYds||0,rush:t?.rushYds||0,fd:t?.fd||0,tdc:t?.d3c||0,tda:t?.d3a||0,to:t?.to||0,sacked:t?.sacks||0,pen:t?.penYds||0,top:t?.top||0});
  const players={};
  for(const [id,p] of Object.entries(r.players||{}))players[id]={name:p.s||p.n,full:p.n,jersey:p.j,pass:p.pass&&{c:p.pass.c||0,a:p.pass.a||0,yds:p.pass.yds||0,td:p.pass.td||0,int:p.pass.int||0},
    rush:p.rush&&{car:p.rush.car||0,yds:p.rush.yds||0,td:p.rush.td||0,lng:p.rush.lng||0},rec:p.rec&&{rec:p.rec.rec||0,tgt:p.rec.tgt||0,yds:p.rec.yds||0,td:p.rec.td||0,lng:p.rec.lng||0},def:p.def,kick:p.kick};
  return {id:r.gid,date:r.date,week:r.week,home:r.home,opp:r.opp,pf:r.pf,pa:r.pa,line:r.market?.line??null,ou:r.market?.ou??null,team:side(r.t),allowed:side(r.o),players};
}

/* ---------- metric helpers ---------- */
const acc=()=>({n:0,ae:0,se:0,brier:0,ll:0,bn:0,buckets:Array.from({length:10},()=>({n:0,p:0,y:0})),obs:null});
let TRACK=false; const CTX={gid:null,id:null};
function addPoint(a,pred,actual){if(TRACK)(a.obs=a.obs||new Map()).set(CTX.gid+'|'+CTX.id+'|'+(a.n),[CTX.gid,Math.abs(pred-actual)]);a.n++;a.ae+=Math.abs(pred-actual);a.se+=(pred-actual)**2}
function addProb(a,p,y){p=Math.min(1-1e-6,Math.max(1e-6,p));if(TRACK)(a.obs=a.obs||new Map()).set(CTX.gid+'|'+CTX.id+'|'+(CTX.k??a.bn),[CTX.gid,(p-y)**2]);a.bn++;a.brier+=(p-y)**2;a.ll+=-(y*Math.log(p)+(1-y)*Math.log(1-p));const b=a.buckets[Math.min(9,Math.floor(p*10))];b.n++;b.p+=p;b.y+=y}
function fin(a){
  const o={n:a.n||a.bn};
  if(a.n){o.mae=a.ae/a.n;o.rmse=Math.sqrt(a.se/a.n)}
  if(a.bn){o.brier=a.brier/a.bn;o.logloss=a.ll/a.bn;
    o.calibration=a.buckets.filter(b=>b.n).map((b,i)=>({bucket:`${i*10}-${i*10+10}%`,n:b.n,predicted:b.p/b.n,actual:b.y/b.n}));
    o.ece=a.buckets.reduce((s,b)=>s+(b.n?b.n*Math.abs(b.p/b.n-b.y/b.n):0),0)/a.bn}
  return o;
}
const R={}; // R[period][model][metric] -> accumulator
const get=(period,model,metric)=>((R[period]=R[period]||{})[model]=R[period][model]||{})[metric]=R[period][model][metric]||acc();
const periodOf=(s,w)=>s<HOLDOUT_FROM?'tuning':(s>FRESH_S||(s===FRESH_S&&w>=FRESH_W))?'fresh':'holdout';

/* ---------- player milestone thresholds scored for every model ---------- */
const DISPLAY_STEPS={rushYds:[20,30,40,50,60,70,80,90,100,120],recYds:[20,30,40,50,60,70,80,90,100,120],rec:[2,3,4,5,6,7,8,9],passYds:[150,175,200,225,250,275,300,325]};
const THR={rushYds:{cat:'rush',k:'yds',t:[40,60,80]},recYds:{cat:'rec',k:'yds',t:[40,60,80]},rec:{cat:'rec',k:'rec',t:[3,5,7]},passYds:{cat:'pass',k:'yds',t:[200,250,275]}};
function v1MilestoneP(vals,opp,lg,oppKey,t){ // mirrors core.js playerLegs for any threshold
  const l5=vals.slice(-5);
  const hit=vals.filter(v=>v>=t).length/vals.length, hit5=l5.filter(v=>v>=t).length/l5.length;
  const oppF=opp&&opp.G?Math.max(-0.08,Math.min(0.08,0.5*((opp.def[oppKey]/(oppKey==='pass'?lg.pass:lg.rush))-1))):0;
  const pe=Math.max(0.4,Math.min(0.92,(0.6*hit+0.4*hit5)*(1+oppF)));
  return 0.8*pe+0.1;
}

/* ---------- walk forward ---------- */
function walk(v2cfg,opt){
  opt=opt||{};for(const k of Object.keys(R))delete R[k];
  const v2res={margin:[],total:[]};
for(const season of seasons){
  if(opt.only==='tuning'&&season>=HOLDOUT_FROM)continue;
  const S=all.filter(r=>r.season===season);
  const weeks=[...new Set(S.filter(r=>r.stype===2).map(r=>r.week))].sort((a,b)=>a-b);
  for(const w of weeks){
    if(w<MIN_WEEK)continue;
    const games=S.filter(r=>r.stype===2&&r.week===w); if(!games.length)continue;
    const cutoff=Math.min(...games.map(r=>+new Date(r.date)));
    const prior=all.filter(r=>+new Date(r.date)<cutoff);           // everything known before kickoff
    const cur=prior.filter(r=>r.season===season);                   // V1 uses this season only
    const byTeam={};for(const r of cur)(byTeam[r.abbr]=byTeam[r.abbr]||[]).push(toV1(r));
    const seasonsV1={};for(const [k,v] of Object.entries(byTeam))seasonsV1[k]=Core.season(v);
    const lg=Core.league(seasonsV1);
    const v2=V2&&v2cfg?V2.fit(prior,{season,week:w,cutoff},v2cfg):null;
    const P=periodOf(season,w);
    if(v2&&opt.resid&&P!=='tuning'){v2.resid.margin=opt.resid.margin;v2.resid.total=opt.resid.total}
    for(const home of games.filter(r=>r.home)){CTX.gid=home.gid;CTX.id='g';CTX.k=0;
      const away=games.find(r=>r.gid===home.gid&&!r.home); if(!away)continue;
      const A=seasonsV1[away.abbr],H=seasonsV1[home.abbr]; if(!A||!H||A.G<2||H.G<2)continue;
      const margin=home.pf-home.pa, total=home.pf+home.pa, hw=margin>0?1:margin<0?0:0.5;
      // V1
      const p1=Core.project(A,H,lg);
      addPoint(get(P,'v1','margin'),p1.margin,margin);addPoint(get(P,'v1','total'),p1.total,total);
      if(hw!==0.5)addProb(get(P,'v1','winner'),p1.pHome,hw);
      // baseline: plain season averages, no home field, no shrinkage
      const bh=(H.ppg+A.papg)/2, ba=(A.ppg+H.papg)/2;
      addPoint(get(P,'baseline','margin'),bh-ba,margin);addPoint(get(P,'baseline','total'),bh+ba,total);
      if(hw!==0.5)addProb(get(P,'baseline','winner'),Core.Phi((bh-ba)/13.5),hw);
      // market (ESPN-recorded line; timing not verified)
      const mk=home.market;
      if(mk&&mk.line!=null){addPoint(get(P,'market','margin'),-mk.line,margin);
        const f=Odds.devig(mk.ml,mk.mlOpp); if(f&&hw!==0.5)addProb(get(P,'market','winner'),f.a,hw);
        // spread cover probability (V1 vs no-vig market)
        const res=Odds.settle(margin,'over',-mk.line); // home covers if margin > -line
        if(res!=='push'){const y=res==='win'?1:0;addProb(get(P,'v1','cover'),Core.Phi((p1.margin+mk.line)/13.5),y);
          const fs2=Odds.devig(mk.linePx,mk.linePxOpp);if(fs2)addProb(get(P,'market','cover'),fs2.a,y)}}
      if(mk&&mk.ou!=null){addPoint(get(P,'market','total'),mk.ou,total);
        const res=Odds.settle(total,'over',mk.ou);
        if(res!=='push'){const y=res==='win'?1:0;addProb(get(P,'v1','over'),1-Core.Phi((mk.ou-p1.total)/10.5),y);
          const fo=Odds.devig(mk.overPx,mk.underPx);if(fo)addProb(get(P,'market','over'),fo.a,y)}}
      // V2
      if(v2){const g2=v2.game(away,home);
        if(g2){if(P==='tuning'){v2res.margin.push(margin-g2.margin);v2res.total.push(total-g2.total);
            // joint error set from one real game, used by the simulator to keep script/volume links realistic
            const vh=g2.volume.home,va=g2.volume.away,ht=home.t||{},at=away.t||{};
            if(ht.passAtt!=null&&at.passAtt!=null&&ht.rushAtt!=null&&at.rushAtt!=null)(v2res.tuples=v2res.tuples||[]).push([margin-g2.margin,total-g2.total,ht.passAtt-vh.passAtt,ht.rushAtt-vh.rushAtt,at.passAtt-va.passAtt,at.rushAtt-va.rushAtt])}
          addPoint(get(P,'v2','margin'),g2.margin,margin);addPoint(get(P,'v2','total'),g2.total,total);if(hw!==0.5)addProb(get(P,'v2','winner'),g2.pHome,hw);
          if(mk&&mk.line!=null){const res=Odds.settle(margin,'over',-mk.line);if(res!=='push')addProb(get(P,'v2','cover'),g2.pCover(mk.line),res==='win'?1:0)}
          if(mk&&mk.ou!=null){const res=Odds.settle(total,'over',mk.ou);if(res!=='push')addProb(get(P,'v2','over'),g2.pOver(mk.ou),res==='win'?1:0)}}}
    }
    // player milestones: players who appeared in this week's game and had >= 3 prior appearances this season
    if(opt.noPlayers)continue;
    // joint simulation check (final holdout run only): marginals and same-game pairs vs. outcomes
    if(v2&&Sim&&opt.resid&&opt.resid.tuples&&P!=='tuning'){
      for(const home of games.filter(r=>r.home)){
        const away=games.find(r=>r.gid===home.gid&&!r.home); if(!away)continue;
        const params=(r,o)=>Object.keys(r.players||{}).map(pid=>v2.playerParams({abbr:r.abbr,opp:o.abbr,home:r.home,neutral:r.neutral},pid)).filter(p=>p&&(p.carS>0.03||p.tgtS>0.03||p.attS>0.5));
        const sim=Sim.simulateGame({fit:v2,gameId:home.gid,home:home.abbr,away:away.abbr,neutral:home.neutral,players:{home:params(home,away),away:params(away,home)},tuples:opt.resid.tuples,n:2000});
        if(!sim)continue;
        const leg=(pid,stat,line,team)=>({pid,team,rule:{stat,kind:'atLeast',line}});
        const pr=(l)=>Sim.joint(sim,[l],home.abbr)?.p;
        for(const r of [home,away]){
          const ps=Object.entries(r.players||{});
          for(const [pid,p] of ps){
            if(!sim.stats[pid])continue;CTX.gid=home.gid;CTX.id=pid;
            for(const [key,stat,cat,k,ts] of [['rushYds','rush.yds','rush','yds',[40,60,80]],['recYds','rec.yds','rec','yds',[40,60,80]],['rec','rec.rec','rec','rec',[3,5,7]],['passYds','pass.yds','pass','yds',[200,250,275]]]){
              const a=p[cat]?.[k]; if(a==null)continue;
              const an=v2.player({abbr:r.abbr,opp:r.opp,home:r.home,neutral:r.neutral},pid,cat,k); if(!an)continue; // same players as the analytic V2 check
              for(const t of ts){CTX.k=key+t;const q=pr(leg(pid,stat,t,r.abbr));if(q!=null)addProb(get(P,'sim',key),q,a>=t?1:0)}
            }
          }
          // same-game pairs: team QB passing 225+ with each receiver 50+; team wins with each runner 60+
          const qb=ps.find(([pid,p])=>p.pass&&p.pass.a>=15&&sim.stats[pid]);
          for(const [pid,p] of ps){
            if(!sim.stats[pid])continue;CTX.gid=home.gid;CTX.id=pid;CTX.k='pair';
            if(qb&&pid!==qb[0]&&p.rec&&p.rec.tgt>=3){const A=leg(qb[0],'pass.yds',225,r.abbr),B=leg(pid,'rec.yds',50,r.abbr);
              const y=(qb[1].pass.yds>=225&&p.rec.yds>=50)?1:0, j=Sim.joint(sim,[A,B],home.abbr), pa=pr(A),pb=pr(B);
              if(j&&pa!=null&&pb!=null){addProb(get(P,'sim','pair:qb+wr'),j.p,y);addProb(get(P,'independent','pair:qb+wr'),pa*pb,y)}}
            if(p.rush&&p.rush.car>=8){const A={team:r.abbr,rule:{stat:'margin',kind:'over',line:0}},B=leg(pid,'rush.yds',60,r.abbr);
              const y=((r.pf-r.pa)>0&&p.rush.yds>=60)?1:0, j=Sim.joint(sim,[A,B],home.abbr), pa=pr(A),pb=pr(B);
              if(j&&pa!=null&&pb!=null){addProb(get(P,'sim','pair:win+rb'),j.p,y);addProb(get(P,'independent','pair:win+rb'),pa*pb,y)}}
          }
        }
      }
    }
    /* production population: every player in the team's last two games (as the app lists them), scored the way the
       forecast ledger settles: void if he has no box-score entry, 0 if he has an entry but no line in that stat.
       ESPN's injury list is read after the game, so Out/Doubtful/IR exclusion here has unverified timing. */
    if(v2)for(const r of games){
      const mine=cur.filter(x=>x.abbr===r.abbr).sort((a,b)=>new Date(a.date)-new Date(b.date)), last2=mine.slice(-2);
      const ids=new Set(last2.flatMap(x=>Object.keys(x.players||{})));
      const inj=new Map((r.inj||[]).map(i=>[String(i.id),String(i.status||'')]));
      const rec={abbr:r.abbr,opp:r.opp,home:r.home,neutral:r.neutral};
      for(const pid of ids){
        if(/^(out|doubtful|injured reserve|ir)/i.test(inj.get(pid)||''))continue;
        const box=r.players?.[pid]; if(!box)continue;              // void: no box-score entry
        CTX.gid=r.gid;CTX.id=pid;
        const gp=mine.filter(x=>x.players?.[pid]);
        for(const [key,M] of Object.entries(THR)){
          const d=v2.player(rec,pid,M.cat,M.k==='rec'?'rec':M.k); if(!d)continue;
          const vals=gp.map(x=>x.players[pid]?.[M.cat]?.[M.k]).filter(v=>v!=null); if(vals.length<3)continue;
          const actual=box[M.cat]?.[M.k]??0;
          // displayed rule: highest step with p >= 0.60
          let best=null;for(const t of DISPLAY_STEPS[key]){const q=d.pAtLeast(t);if(q>=0.6)best={t,p:q}}
          if(best){CTX.k='d';addProb(get(P,'v2','shown:'+key),best.p,actual>=best.t?1:0)}
          M.t.forEach((t,i)=>{CTX.k=i;const y=actual>=t?1:0;addProb(get(P,'v2','pop:'+key),d.pAtLeast(t),y);if(opt.calibPairs&&P==='tuning'&&key==='passYds')opt.calibPairs.push([d.pAtLeast(t),y]);
            addProb(get(P,'baseline','pop:'+key),(vals.filter(v=>v>=t).length+1)/(vals.length+2),y)});
          // opportunity counts for the dispersion fit (tuning seasons only)
          if(opt.dispPairs&&P==='tuning'&&d.oppMean>0&&(key==='rushYds'||key==='recYds'||key==='passYds')){
            const n=key==='rushYds'?(box.rush?.car||0):key==='recYds'?(box.rec?.tgt||0):(box.pass?.a||0);
            opt.dispPairs[d.oppKind].push([d.oppMean,n])}
        }
        const pt=v2.playerTD(rec,pid);
        if(pt!=null){const y=((box.rush?.td||0)+(box.rec?.td||0))>0?1:0;CTX.k=0;addProb(get(P,'v2','pop:anytimeTD'),pt,y);if(pt>=0.3){CTX.k='d';addProb(get(P,'v2','shown:anytimeTD'),pt,y)}}
      }
    }
    for(const r of games){
      const S1=seasonsV1[r.abbr], Opp=seasonsV1[r.opp]; if(!S1)continue;
      for(const [pid,p] of Object.entries(r.players||{})){
        const q=S1.players.find(x=>x.id===pid); if(!q)continue;CTX.gid=r.gid;CTX.id=pid;
        for(const [key,M] of Object.entries(THR)){
          const st=S1.stat(q,M.cat); if(!st||st.g<3)continue;
          const actual=p[M.cat]?.[M.k]; if(actual==null)continue;   // did not record this stat category -> not scored
          const vals=st.vals(M.k);
          addPoint(get(P,'baseline',key+':value'),st.per(M.k),actual);
          const v2p=v2?v2.player(r,pid,M.cat,M.k):null;
          if(v2p)addPoint(get(P,'v2',key+':value'),v2p.mean,actual);
          for(const [i,t] of M.t.entries()){CTX.k=key+i;
            const y=actual>=t?1:0;
            addProb(get(P,'baseline',key),(vals.filter(v=>v>=t).length+1)/(vals.length+2),y);
            addProb(get(P,'v1',key),v1MilestoneP(vals,Opp,lg,M.cat==='rush'?'rush':'pass',t),y);
            if(v2p)addProb(get(P,'v2',key),v2p.pAtLeast(t),y);
          }
        }
        // anytime TD (rushing or receiving)
        const tdG=S1.tdGames(q), pl=S1.played(q);
        if(pl>=3&&(q.log.some(x=>x&&(x.rush||x.rec)))){
          const y=((p.rush?.td||0)+(p.rec?.td||0))>0?1:0;CTX.k='td';
          addProb(get(P,'baseline','anytimeTD'),(tdG+1)/(pl+2),y);
          const l5=q.log.slice(-5).filter(Boolean),l5r=l5.length?l5.filter(x=>((x.rush?.td||0)+(x.rec?.td||0))>0).length/l5.length:0;
          addProb(get(P,'v1','anytimeTD'),Math.min(0.8,0.6*tdG/pl+0.4*l5r)*0.8+0.1,y);
          const v2t=v2?v2.playerTD(r,pid):null; if(v2t!=null)addProb(get(P,'v2','anytimeTD'),v2t,y);
        }
      }
    }
  }
}
  return v2res;
}

/* ---------- tuning on seasons before the holdout only, then one final run ---------- */
let chosen=null, tuning={};
if(V2){
  const score=m=>{const t=R.tuning?.v2;return t?.[m]?fin(t[m]):null};
  let best=null;
  for(const teamHLweeks of [6,12,24])for(const ridge of [3,6,12]){
    const cfg={...V2.DEFAULT,teamHLweeks,ridge}; walk(cfg,{only:'tuning',noPlayers:true});
    const m=score('margin'),t=score('total'); if(!m||!t)continue;
    const obj=m.rmse+t.rmse; tuning[`team hl${teamHLweeks} ridge${ridge}`]={marginRMSE:m.rmse,totalRMSE:t.rmse};
    if(!best||obj<best.obj)best={obj,cfg};
  }
  chosen=best?best.cfg:{...V2.DEFAULT};
  const hlBest={};
  for(const hl of [3,5,8,12]){
    walk({...chosen,playerHL:{rush:hl,rec:hl,pass:hl}},{only:'tuning'});
    for(const [stat,cat] of [['rushYds','rush'],['recYds','rec'],['rec','rec'],['passYds','pass']]){
      const r=score(stat); if(!r)continue; tuning[`player hl${hl} ${stat}`]={brier:r.brier,n:r.n};
      if(!hlBest[stat]||r.brier<hlBest[stat].brier)hlBest[stat]={hl,brier:r.brier,cat};
    }
  }
  const pick=(stat,d)=>hlBest[stat]?.hl??d;
  chosen={...chosen,playerHL:{rush:pick('rushYds',5),rec:Math.round((pick('recYds',5)+pick('rec',5))/2),pass:pick('passYds',5)}};
  // league-rate recency and player efficiency half-life, scored on the production population (tuning seasons only)
  const popObj=()=>['pop:rushYds','pop:recYds','pop:rec','pop:passYds'].reduce((s,k)=>{const r=score(k);return s+(r?r.brier*r.n:0)},0);
  let bestE=null;
  for(const lgHLweeks of [null,10,20])for(const effHLmult of [1.5,3]){
    const cfg={...chosen,lgHLweeks,effHLmult};walk(cfg,{only:'tuning'});const o=popObj(),pp=score('pop:passYds');
    tuning[`league hl${lgHLweeks??'flat'} effx${effHLmult}`]={popBrierSum:o,passBrier:pp?.brier};
    if(!bestE||o<bestE.o)bestE={o,lgHLweeks,effHLmult}}
  chosen={...chosen,lgHLweeks:bestE.lgHLweeks,effHLmult:bestE.effHLmult};
  // negative-binomial size by maximum likelihood on tuning-season (projected mean, actual count) pairs
  const pairs={rush:[],rec:[],pass:[]};walk(chosen,{only:'tuning',dispPairs:pairs});
  const lgam=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(const q of c)s+=q/++y;return -t+Math.log(2.5066282746310005*s/x)};
  const nbLL=(r,P2)=>P2.reduce((s,[m,n])=>s+lgam(n+r)-lgam(r)-lgam(n+1)+r*Math.log(r/(r+m))+n*Math.log(m/(r+m)),0);
  const disp={};
  for(const k of ['rush','rec','pass']){const P2=pairs[k].filter(([m])=>m>0.05);let b=null;
    for(const r of [1,1.5,2,2.5,3,4,5,6,8,10,13,16,20,25,32,40,50,65,80,100]){const ll=nbLL(r,P2);if(!b||ll>b.ll)b={r,ll}}
    disp[k]=b?b.r:V2.DEFAULT.disp[k];tuning[`nb size ${k}`]={mle:disp[k],pairs:P2.length,previous:V2.DEFAULT.disp[k]}}
  chosen={...chosen,disp};
  // Platt recalibration of passing probabilities: logistic fit of outcome on logit(p), tuning seasons only
  {const pairs=[];walk({...chosen,calib:null},{only:'tuning',calibPairs:pairs});
   let a=0,b=1;for(let it=0;it<50;it++){let g0=0,g1=0,h00=0,h01=0,h11=0;for(const [p,y] of pairs){const q=Math.min(1-1e-6,Math.max(1e-6,p)),x=Math.log(q/(1-q)),m=1/(1+Math.exp(-(a+b*x))),w=m*(1-m);g0+=y-m;g1+=(y-m)*x;h00+=w;h01+=w*x;h11+=w*x*x}
     const det=h00*h11-h01*h01;if(!det)break;const da=(h11*g0-h01*g1)/det,db=(h00*g1-h01*g0)/det;a+=da;b+=db;if(Math.abs(da)+Math.abs(db)<1e-9)break}
   chosen={...chosen,calib:{pass:{a,b}}};tuning['passing recalibration']={a,b,pairs:pairs.length}}
  console.log('chosen V2 config',JSON.stringify(chosen));
}
const v2resid=walk(chosen?{...chosen,calib:null}:chosen,{});   // full run without recalibration: residuals + the comparison baseline
const noCal=V2&&R.holdout?.v2?.['pop:passYds']?{h:fin(R.holdout.v2['pop:passYds']),s:R.holdout.v2['shown:passYds']?fin(R.holdout.v2['shown:passYds']):null}:null;
TRACK=true;
if(V2){walk(chosen,{resid:v2resid});
  // keep the recalibration only if it also improves the holdout (Brier of all passing milestones, production population)
  const withCal=R.holdout?.v2?.['pop:passYds']?fin(R.holdout.v2['pop:passYds']):null;
  const keep=!!(chosen.calib&&noCal&&withCal&&withCal.brier<noCal.h.brier);
  tuning['passing recalibration']={...tuning['passing recalibration'],holdoutBrierWithout:noCal?.h.brier,holdoutBrierWith:withCal?.brier,holdoutEceWithout:noCal?.h.ece,holdoutEceWith:withCal?.ece,kept:keep};
  if(!keep&&chosen.calib){chosen={...chosen,calib:null};walk(chosen,{resid:v2resid})}
}
else walk(chosen,{});
/* paired comparisons on identical observations, resampling whole games (2,000 bootstrap draws) */
function paired(a,b){
  if(!a?.obs||!b?.obs)return null;const rows=[];for(const [k,[g,l]] of a.obs){const o=b.obs.get(k);if(o)rows.push([g,l-o[1],l,o[1]])}
  if(rows.length<30)return null;const by=new Map();for(const r of rows){const L=by.get(r[0])||[];L.push(r);by.set(r[0],L)}
  const G=[...by.values()].map(L=>[L.reduce((s,r)=>s+r[1],0),L.length]);let seed=1234567;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const reps=[];for(let i=0;i<2000;i++){let s=0,n=0;for(let j=0;j<G.length;j++){const x=G[Math.floor(rnd()*G.length)];s+=x[0];n+=x[1]}reps.push(s/n)}reps.sort((x,y)=>x-y);
  const mean=rows.reduce((s,r)=>s+r[1],0)/rows.length, lb=rows.reduce((s,r)=>s+r[3],0)/rows.length;
  return {n:rows.length,games:G.length,diff:mean,lo:reps[50],hi:reps[1949],p:Math.min(1,2*Math.min(reps.filter(x=>x<=0).length,reps.filter(x=>x>=0).length)/2000),pct:lb?100*mean/lb:null};
}
const tests={};
for(const [period,models] of Object.entries(R)){tests[period]={};
  for(const k of new Set(Object.values(models).flatMap(m=>Object.keys(m)))){const t={};
    const ref=models.v1?.[k]?'v1':'baseline';
    for(const m of ['v2','sim'])if(models[m]?.[k]&&models[ref]?.[k]&&m!==ref)t[m+'_vs_'+ref]=paired(models[m][k],models[ref][k]);
    for(const m of ['v1','v2'])if(models[m]?.[k]&&models.market?.[k])t[m+'_vs_market']=paired(models[m][k],models.market[k]);
    if(Object.values(t).some(Boolean))tests[period][k]=t}}
/* ---------- write results ---------- */
const out={generated:new Date().toISOString(),seasons,holdoutFrom:HOLDOUT_FROM,freshFrom:`${FRESH_S} week ${FRESH_W}`,minWeek:MIN_WEEK,v2:!!V2,v2config:chosen,tuning,results:{},tests};
for(const [period,models] of Object.entries(R)){out.results[period]={};for(const [m,metrics] of Object.entries(models)){out.results[period][m]={};for(const [k,a] of Object.entries(metrics))out.results[period][m][k]=fin(a)}}
fs.mkdirSync(path.join(DIR,'backtest'),{recursive:true});
fs.writeFileSync(path.join(DIR,'backtest','results.json'),JSON.stringify(out,null,1));
fs.writeFileSync(path.join(DIR,'backtest','v2-residuals.json'),JSON.stringify(v2resid));
// markdown summary
const f=(x,d=3)=>x==null?'–':x.toFixed(d);
let md=`# Walk-forward backtest\n\nGenerated ${out.generated}. Seasons ${seasons.join(', ')}; tuning < ${HOLDOUT_FROM} <= holdout. Weeks ${MIN_WEEK}+ of the regular season. Lower is better for every column.\n`;
for(const period of ['tuning','holdout','fresh']){const M=out.results[period];if(!M)continue;
  md+=`\n## ${period}${period==='fresh'?' (never used for any model choice)':''}\n\n| metric | model | n | MAE | RMSE | Brier | log loss | ECE |\n|---|---|---|---|---|---|---|---|\n`;
  const metrics=[...new Set(Object.values(M).flatMap(x=>Object.keys(x)))].sort();
  for(const k of metrics)for(const m of ['baseline','v1','v2','sim','independent','market'])if(M[m]?.[k]){const r=M[m][k];md+=`| ${k} | ${m} | ${r.n} | ${f(r.mae,2)} | ${f(r.rmse,2)} | ${f(r.brier,4)} | ${f(r.logloss,4)} | ${f(r.ece,3)} |\n`}}
fs.writeFileSync(path.join(DIR,'backtest','summary.md'),md);
/* a market is "validated" for EV display only if, on the holdout, the deployed model is at least as well calibrated
   as needed (ECE <= 0.03 with n >= 300) and its Brier score is no worse than the no-vig market's */
const H=out.results.holdout||{}, live=process.env.LIVE_MODEL||'v1', validated=[];
for(const [mk,key] of [['spread','cover'],['total','over'],['moneyline','winner']]){
  const a=H[live]?.[key], b=H.market?.[key];
  if(a&&a.n>=300&&a.ece<=0.03&&b&&b.n>=300&&a.brier<=b.brier)validated.push(mk);
}
/* per-market model choice: V2 is used for a market only if it beats V1 on BOTH the tuning seasons and the untouched holdout */
const T=out.results.tuning||{};
const better=(k,lowerKey)=>{const h2=H.v2?.[k],h1=H.v1?.[k]||H.baseline?.[k],t2=T.v2?.[k],t1=T.v1?.[k]||T.baseline?.[k];
  return !!(h2&&h1&&t2&&t1&&h2[lowerKey]<h1[lowerKey]&&t2[lowerKey]<t1[lowerKey])};
const activeModel={margin:better('margin','mae')?'v2':'v1',winner:better('winner','brier')?'v2':'v1',spread:better('cover','brier')?'v2':'v1',total:better('total','mae')&&better('over','brier')?'v2':'v1',
  rushYds:better('rushYds','brier')?'v2':'v1',recYds:better('recYds','brier')?'v2':'v1',rec:better('rec','brier')?'v2':'v1',passYds:better('passYds','brier')?'v2':'v1',anytimeTD:better('anytimeTD','brier')?'v2':'v1'};
fs.writeFileSync(path.join(DIR,'backtest','validation.json'),JSON.stringify({generated:out.generated,liveModel:live,validatedMarkets:validated,rule:'holdout n>=300, ECE<=0.03, Brier <= no-vig market',activeModel,activeRule:'V2 only where it beats V1 on tuning AND holdout',v2config:chosen},null,1));
console.log(md);console.log('validated markets:',validated,'active models:',JSON.stringify(activeModel));
