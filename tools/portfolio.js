/* Simulated $100-per-bet portfolio, graded automatically.
   Bets = forecasts in the immutable ledger that carried a real sportsbook price when first recorded before kickoff
   (one bet per game/market/player: the first recorded line), plus daily parlays that had a quotable book price.
   Settlement uses the final box scores (void if the player has no box-score entry; sportsbook push rules).
   Closing-line value (CLV) compares the bet price with the last pre-kickoff quote at the same book and line. */
const fs=require('fs'),path=require('path');
const Odds=require('../app/src/main/assets/odds.js');
const Ledger=require('./ledger.js');
const OH=require('./lib/odds-history.js');
const STAKE=100;
const readJsonl=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];
const PROP={'rush.yds':'player_rush_yds','rec.yds':'player_reception_yds','rec.rec':'player_receptions','pass.yds':'player_pass_yds',td:'player_anytime_td'};
const MKT_LABEL=p=>p.market==='ML'?'Moneyline':p.market==='SPR'?'Spread':p.market==='TOT'?'Total':p.stat==='td'?'Anytime TD':
  ({'rush.yds':'Rushing yards','rec.yds':'Receiving yards','rec.rec':'Receptions','pass.yds':'Passing yards'})[p.stat]||p.stat;

/* where in the odds history this bet's quote lives */
function quoteSpec(p,games){
  const g=games[p.gid];
  if(p.market==='SPR'&&g)return {mkt:'spread',sel:p.team===g.home?'home':'away',other:p.team===g.home?'away':'home'};
  if(p.market==='ML'&&g)return {mkt:'ml',sel:p.team===g.home?'home':'away',other:p.team===g.home?'away':'home'};
  if(p.market==='TOT')return {mkt:'total',sel:p.kind==='under'?'under':'over',other:p.kind==='under'?'over':'under'};
  if(PROP[p.stat]&&p.player)return {mkt:PROP[p.stat],sel:p.stat==='td'?'yes':(p.kind==='under'?'under':'over'),other:p.stat==='td'?null:(p.kind==='under'?'over':'under'),player:OH.normName(p.player)};
  return null;
}
function closingFor(p,spec,closeIdx){
  if(!spec)return null;
  const book=p.book||'DraftKings';
  const get=sel=>closeIdx.get([p.gid,book.toLowerCase(),spec.mkt,spec.player||'',sel].join('|'));
  const mine=get(spec.sel); if(!mine)return null;
  const other=spec.other?get(spec.other):null;
  return {point:mine.point,price:mine.price,otherPrice:other&&(spec.mkt==='ml'||other.point===(spec.mkt==='spread'?-mine.point:mine.point))?other.price:null,ts:mine.ts};
}
function clvOf(p,close){
  if(!close||close.price==null||p.price==null)return null;
  // bet line on the same footing as the quote: spreads are stored as the side's own number (+3.5), the rule as margin > -3.5
  const betPoint=p.market==='SPR'?-p.line:p.market==='ML'?null:p.line;
  const dec=Odds.americanToDecimal(p.price);
  if(betPoint!=null&&close.point!=null&&close.point!==betPoint){
    // points gained versus the close (+ = we hold the better number)
    const pts=p.market==='SPR'?betPoint-close.point:(p.kind==='under'?betPoint-close.point:close.point-betPoint);
    return {moved:true,points:pts};
  }
  if(close.otherPrice!=null){const f=Odds.devig(close.price,close.otherPrice);if(f)return {moved:false,clv:f.a*dec-1}}
  return {moved:false,clv:dec/Odds.americanToDecimal(close.price)-1,oneSided:true};
}
function settleSingle(p,recs){
  const a=Ledger.actualFor(p,recs); if(a==null)return null;
  if(a==='void')return {result:'void',actual:null,pnl:0};
  const r=Odds.settle(a,p.kind,p.line);
  return {result:r,actual:a,pnl:r==='win'?STAKE*(Odds.americanToDecimal(p.price)-1):r==='loss'?-STAKE:0};
}
function settleParlay(par,recs){
  let dec=1,anyOpen=false,lost=false,live=0;
  for(const l of par.legs){
    const a=Ledger.actualFor({gid:l.gid,team:l.team,pid:l.pid,stat:l.stat},recs);
    if(a==null){anyOpen=true;continue}
    if(a==='void')continue;                                    // void leg drops out (book rule)
    const r=Odds.settle(a,l.kind,l.line);
    if(r==='loss')lost=true; else if(r==='win'){dec*=Odds.americanToDecimal(l.price);live++}
  }
  if(lost)return {result:'loss',pnl:-STAKE};
  if(anyOpen)return null;
  if(!live)return {result:'void',pnl:0};
  return {result:'win',pnl:STAKE*(dec-1)};
}
function summarize(name,bets){
  const s=bets.filter(b=>b.settle&&b.settle.result!=='void');
  const w=s.filter(b=>b.settle.result==='win').length,l=s.filter(b=>b.settle.result==='loss').length,pu=s.filter(b=>b.settle.result==='push').length;
  const staked=(w+l)*STAKE, profit=s.reduce((a,b)=>a+b.settle.pnl,0);
  const ord=s.slice().sort((a,b)=>new Date(a.ko)-new Date(b.ko));let cum=0,peak=0,dd=0;const curve=[];
  for(const b of ord){cum+=b.settle.pnl;peak=Math.max(peak,cum);dd=Math.max(dd,peak-cum);const d=String(b.ko).slice(0,10);if(curve.length&&curve[curve.length-1].d===d)curve[curve.length-1].pnl=cum;else curve.push({d,pnl:cum})}
  const cl=bets.filter(b=>b.clv&&!b.clv.moved&&b.clv.clv!=null), mv=bets.filter(b=>b.clv&&b.clv.moved);
  // 95% interval for ROI from the per-bet returns (normal approximation; shown only with 30+ settled bets)
  const r=ord.filter(b=>b.settle.result!=='push').map(b=>b.settle.pnl/STAKE), m=r.length?r.reduce((a,b)=>a+b,0)/r.length:null;
  const sd=r.length>1?Math.sqrt(r.reduce((a,b)=>a+(b-m)**2,0)/(r.length-1)):null;
  return {name,bets:bets.length,open:bets.filter(b=>!b.settle).length,settled:w+l+pu,voids:bets.filter(b=>b.settle?.result==='void').length,w,l,push:pu,staked,profit,
    roi:staked?profit/staked:null,roiLo:r.length>=30?m-1.96*sd/Math.sqrt(r.length):null,roiHi:r.length>=30?m+1.96*sd/Math.sqrt(r.length):null,
    avgPrice:bets.length?bets.reduce((a,b)=>a+(b.price!=null?Odds.americanToDecimal(b.price):0),0)/bets.length:null,
    clvN:cl.length,clvAvg:cl.length?cl.reduce((a,b)=>a+b.clv.clv,0)/cl.length:null,beatClose:cl.length?cl.filter(b=>b.clv.clv>0).length/cl.length:null,
    movedN:mv.length,movedOurWay:mv.length?mv.filter(b=>b.clv.points>0).length/mv.length:null,maxDrawdown:dd,curve};
}
function compute({ledgerDir,recs,oddsRows,slate,games}){
  const preds=fs.existsSync(ledgerDir||'')?fs.readdirSync(ledgerDir).filter(f=>/^predictions-\d{4}\.jsonl$/.test(f)).flatMap(f=>readJsonl(path.join(ledgerDir,f))):[];
  const parlays=fs.existsSync(ledgerDir||'')?fs.readdirSync(ledgerDir).filter(f=>/^parlays-\d{4}\.jsonl$/.test(f)).flatMap(f=>readJsonl(path.join(ledgerDir,f))):[];
  // closing quote index: last pre-kickoff row per (gid, book, market, player, selection)
  const closeIdx=new Map();
  for(const r of oddsRows||[]){if(r.ko&&+new Date(r.ts)>=+new Date(r.ko))continue;const k=[r.gid,String(r.book).toLowerCase(),r.mkt,r.player?OH.normName(r.player):'',r.sel].join('|');const e=closeIdx.get(k);if(!e||r.ts>=e.ts)closeIdx.set(k,r)}
  // one bet per game / market / player (first recorded priced forecast)
  // game lines: both sides are recorded, so take only the side the model favours from the first recorded snapshot
  const firstTs=new Map();for(const p of preds){if(p.price==null)continue;const k=[p.gid,p.market,p.stat,['ML','SPR','TOT'].includes(p.market)?'':(p.pid||p.team||'')].join('|');if(!firstTs.has(k)||p.ts<firstTs.get(k))firstTs.set(k,p.ts)}
  const pickOf=new Map();
  for(const p of preds){if(p.price==null)continue;const k=[p.gid,p.market,p.stat,['ML','SPR','TOT'].includes(p.market)?'':(p.pid||p.team||'')].join('|');if(p.ts!==firstTs.get(k))continue;const e=pickOf.get(k);if(!e||p.p>e.p)pickOf.set(k,p)}
  const singles=[];
  for(const p of [...pickOf.values()].sort((a,b)=>a.ts<b.ts?-1:1)){
    const spec=quoteSpec(p,games), close=closingFor(p,spec,closeIdx);
    singles.push({...p,ko:p.kickoff,mlabel:MKT_LABEL(p),settle:settleSingle(p,recs),close,clv:clvOf(p,close)});
  }
  const pars=parlays.map(x=>({...x,ko:x.kickoff,settle:settleParlay(x,recs),clv:null}));
  const props=singles.filter(b=>b.market==='PLY'||b.market==='TD'), gameBets=singles.filter(b=>['ML','SPR','TOT'].includes(b.market));
  const strategies=[
    summarize('Every priced pick',singles),
    summarize('Positive model EV only',singles.filter(b=>b.ev!=null&&b.ev>0)),
    summarize('Player props',props),
    summarize('Game lines',gameBets),
    summarize('Daily parlays (book-priced)',pars)];
  const byMarket=[...new Set(singles.map(b=>b.mlabel))].map(m=>summarize(m,singles.filter(b=>b.mlabel===m))).sort((a,b)=>b.bets-a.bets);
  const recent=[...singles,...pars.map(x=>({...x,label:`${x.size}-leg ${x.set==='td'?'TD':'yards'} parlay`,mlabel:'Parlay'}))]
    .filter(b=>b.settle).sort((a,b)=>new Date(b.ko)-new Date(a.ko)).slice(0,14)
    .map(b=>({label:b.label,mlabel:b.mlabel,price:b.price,p:b.p,result:b.settle.result,actual:b.settle.actual??null,pnl:b.settle.pnl,ko:b.ko,clv:b.clv&&!b.clv.moved?b.clv.clv:null,book:b.book||null}));
  const upcoming=(slate||[]).filter(g=>g&&new Date(g.date)>Date.now()).sort((a,b)=>new Date(a.date)-new Date(b.date));
  const movement=OH.movement(oddsRows||[],upcoming.slice(0,8));
  const nextProps=upcoming.length?OH.propCompare(oddsRows||[],upcoming[0].id).map(x=>({...x,gap:Math.abs(Odds.americanToDecimal(x.dk)-Odds.americanToDecimal(x.fd))})).sort((a,b)=>b.gap-a.gap).slice(0,8):[];
  return {asOf:new Date().toISOString(),stake:STAKE,strategies,byMarket,recent,movement,propCompare:{game:upcoming[0]?`${upcoming[0].away} @ ${upcoming[0].home}`:null,rows:nextProps},
    counts:{predictions:preds.length,pricedBets:singles.length,parlays:pars.length,oddsRows:(oddsRows||[]).length}};
}
module.exports={compute,summarize,settleSingle,settleParlay,clvOf,quoteSpec,STAKE};
