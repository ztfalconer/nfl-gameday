/* Offline test of anytime-TD model variants on one season, walk-forward (review only; the app does not use this).
   Usage: node tools/td-test.js <history-dir> [season] [fromWeek] [toWeek] */
const V2=require('./lib/model-v2.js'), Live=require('./lib/v2-live.js');
const H0=Live.load(process.argv[2]||'history-out');
const SEASON=+(process.argv[3]||2026), W0=+(process.argv[4]||3), W1=+(process.argv[5]||14);
const base=H0.validation?.v2config||V2.DEFAULT;
const V={base:null,opp:{opp:1},share:{share:4},implied:{implied:1},'opp+implied':{opp:1,implied:1},'share+implied':{share:4,implied:1},'opp+share':{opp:1,share:4},all:{opp:1,share:4,implied:1}};
if(process.env.GRID)for(const k of [200,400,800])for(const s of [2,4,8])V[`all oppK${k} shareK${s}`]={opp:1,oppK:k,share:s,implied:1};
const S=H0.recs.filter(r=>r.season===SEASON&&r.stype===2);
const rows=[];
for(let w=W0;w<=W1;w++){
  const games=S.filter(r=>r.week===w); if(!games.length)continue;
  const cutoff=Math.min(...games.map(r=>+new Date(r.date))), prior=H0.recs.filter(r=>+new Date(r.date)<cutoff);
  const fits=Object.fromEntries(Object.entries(V).map(([k,t])=>[k,V2.fit(prior,{season:SEASON,week:w,cutoff},{...base,td:t})]));
  for(const r of games){
    const mk=(r.home?r:games.find(x=>x.gid===r.gid&&x.home))?.market;
    const implied=mk&&mk.line!=null&&mk.ou!=null?(r.home?mk.ou/2-mk.line/2:mk.ou/2+mk.line/2):null;
    const rec={abbr:r.abbr,opp:r.opp,home:r.home,neutral:r.neutral,implied};
    const mine=prior.filter(x=>x.abbr===r.abbr&&x.season===SEASON).sort((a,b)=>new Date(a.date)-new Date(b.date));
    const ids=new Set(mine.slice(-2).flatMap(x=>Object.keys(x.players||{})));
    for(const pid of ids){const p=r.players?.[pid]; if(!p)continue;               // did not play: void
      const pb=fits.base.playerTD(rec,pid); if(pb==null||pb<0.12)continue;
      const o={w,gid:r.gid,team:r.abbr,name:p.n,y:((p.rush?.td||0)+(p.rec?.td||0))>0?1:0};
      for(const k of Object.keys(V))o[k]=fits[k].playerTD(rec,pid);
      if(Object.keys(V).every(k=>o[k]!=null))rows.push(o)}
  }
}
const ll=(p,y)=>{p=Math.min(1-1e-6,Math.max(1e-6,p));return -(y*Math.log(p)+(1-y)*Math.log(1-p))};
const byGame={};for(const o of rows)(byGame[o.gid]=byGame[o.gid]||[]).push(o);
const res={season:SEASON,weeks:[W0,W1],n:rows.length,base:rows.reduce((a,o)=>a+o.y,0)/rows.length,variants:{}};
for(const k of Object.keys(V)){
  const n=rows.length, brier=rows.reduce((a,o)=>a+(o[k]-o.y)**2,0)/n, L=rows.reduce((a,o)=>a+ll(o[k],o.y),0)/n, mean=rows.reduce((a,o)=>a+o[k],0)/n;
  const top=Object.values(byGame).map(g=>g.reduce((b,o)=>o[k]>b[k]?o:b));
  // paired bootstrap by game vs base (Brier difference)
  const gids=Object.keys(byGame), d=gids.map(g=>byGame[g].reduce((a,o)=>a+(o[k]-o.y)**2-(o.base-o.y)**2,0)); let lo=null,hi=null;
  if(k!=='base'){const B=[];let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
    for(let b=0;b<2000;b++){let s=0;for(let i=0;i<gids.length;i++)s+=d[Math.floor(rnd()*gids.length)];B.push(s/n)}B.sort((a,b)=>a-b);lo=B[50];hi=B[1949]}
  res.variants[k]={brier,logloss:L,meanP:mean,topHit:top.reduce((a,o)=>a+o.y,0)/top.length,topP:top.reduce((a,o)=>a+o[k],0)/top.length,dBrier95:lo==null?null:[lo,hi]};
}
console.log(JSON.stringify(res,null,1));
