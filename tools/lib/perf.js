/* Model performance from the forecast ledger (settled forecasts only) plus the backtest summary.
   ROI is computed only for forecasts that carried a real recorded price, as "1 unit on every priced forecast",
   which describes the model, not bets that were placed. Closing-line value needs closing quotes: not available. */
const fs=require('fs'),path=require('path');
const Odds=require('../../app/src/main/assets/odds.js');
const readJsonl=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];
const group=p=>p.market==='ML'?'moneyline':p.market==='SPR'?'spread':p.market==='TOT'?'total':p.market==='TD'?'anytime TD':
  ({'rush.yds':'rushing yards','rec.yds':'receiving yards','rec.rec':'receptions','pass.yds':'passing yards'})[p.stat]||p.stat;
function wilson(k,n){if(!n)return null;const z=1.96,ph=k/n,d=1+z*z/n,c=ph+z*z/(2*n),m=z*Math.sqrt(ph*(1-ph)/n+z*z/(4*n*n));return [(c-m)/d,(c+m)/d]}
function ledgerPerf(dir){
  if(!dir||!fs.existsSync(dir))return null;
  const preds=fs.readdirSync(dir).filter(f=>/^predictions-\d{4}\.jsonl$/.test(f)).flatMap(f=>readJsonl(path.join(dir,f)));
  const last=new Map();for(const s of readJsonl(path.join(dir,'settlements.jsonl')))last.set(s.id,s); // latest settlement wins (corrections)
  const rows=new Map();
  const settled=preds.map(p=>({p,s:last.get(p.id)})).filter(x=>x.s).sort((a,b)=>new Date(a.p.kickoff)-new Date(b.p.kickoff));
  for(const {p,s} of settled){
    const key=p.model+'|'+group(p);
    const r=rows.get(key)||{model:p.model,market:group(p),n:0,wins:0,losses:0,pushes:0,voids:0,brier:0,ll:0,ae:0,se:0,nv:0,buckets:Array.from({length:10},()=>({n:0,p:0,y:0})),priced:0,units:0,peak:0,dd:0,cum:0};
    rows.set(key,r);
    if(s.result==='void'){r.voids++;continue}
    if(s.result==='push'){r.pushes++;continue}
    const y=s.result==='win'?1:0; r.n++; r.wins+=y; r.losses+=1-y;
    const q=Math.min(1-1e-6,Math.max(1e-6,p.p)); r.brier+=(q-y)**2; r.ll+=-(y*Math.log(q)+(1-y)*Math.log(1-q));
    const b=r.buckets[Math.min(9,Math.floor(q*10))]; b.n++; b.p+=q; b.y+=y;
    if(p.mean!=null&&typeof s.actual==='number'){r.nv++;r.ae+=Math.abs(s.actual-p.mean);r.se+=(s.actual-p.mean)**2}
    if(p.price!=null){r.priced++;const d=Odds.americanToDecimal(p.price);r.cum+=y?d-1:-1;r.units=r.cum;r.peak=Math.max(r.peak,r.cum);r.dd=Math.max(r.dd,r.peak-r.cum)}
  }
  const out=[...rows.values()].map(r=>({model:r.model,market:r.market,n:r.n,pushes:r.pushes,voids:r.voids,
    hitRate:r.n?r.wins/r.n:null,hitCI:wilson(r.wins,r.n),avgPredicted:r.n?r.buckets.reduce((a,b)=>a+b.p,0)/r.n:null,
    brier:r.n?r.brier/r.n:null,logloss:r.n?r.ll/r.n:null,mae:r.nv?r.ae/r.nv:null,rmse:r.nv?Math.sqrt(r.se/r.nv):null,
    calibration:r.buckets.map((b,i)=>b.n?{bucket:i*10,n:b.n,predicted:b.p/b.n,actual:b.y/b.n}:null).filter(Boolean),
    priced:r.priced,roi:r.priced?r.units/r.priced:null,maxDrawdown:r.priced?r.dd:null}))
    .sort((a,b)=>a.market.localeCompare(b.market)||a.model.localeCompare(b.model));
  return {forecasts:preds.length,settled:settled.length,rows:out,clv:'not available (no closing quotes recorded)'};
}
function backtestSummary(histDir){
  try{
    const d=JSON.parse(fs.readFileSync(path.join(histDir,'backtest','results.json'),'utf8')), H=d.results.holdout||{};
    const pick=(k,m)=>{const r=H[m]?.[k];return r?{n:r.n,brier:r.brier??null,mae:r.mae??null,ece:r.ece??null}:null};
    const rows=[['Rushing-yd milestones','rushYds'],['Receiving-yd milestones','recYds'],['Receptions','rec'],['Passing-yd milestones','passYds'],['Anytime TD','anytimeTD'],
      ['Game total (points)','total'],['Game margin (points)','margin'],['Winner','winner'],['Spread cover','cover'],['Over/under','over'],['Same-game: QB + receiver','pair:qb+wr'],['Same-game: win + RB','pair:win+rb']]
      .map(([label,k])=>({label,key:k,baseline:pick(k,'baseline'),v1:pick(k,'v1'),v2:pick(k,'v2'),sim:pick(k,'sim'),independent:pick(k,'independent'),market:pick(k,'market')}));
    return {generated:d.generated,seasons:d.seasons,holdoutFrom:d.holdoutFrom,v2config:d.v2config,rows};
  }catch(e){return null}
}
module.exports={ledgerPerf,backtestSummary,wilson};
