/* Immutable forecast ledger + automatic settlement.
   predictions-<season>.jsonl : one line per forecast, written once before kickoff, never edited
   settlements.jsonl          : one line per settlement; later ESPN corrections append a new line marked correction:true
   Usage:
     node tools/ledger.js snapshot <ledger-dir> <legs.json>
     node tools/ledger.js settle   <ledger-dir> <history-dir> */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const Odds=require('../app/src/main/assets/odds.js');
const CONFIG_VERSION='v1-2026-12-13a';

const keyOf=(l,model)=>[model,l.game,l.type,l.team||'',l.pid||'',l.rule?.stat||'',l.rule?.kind||'',l.rule?.line??''].join('|');
const idOf=key=>crypto.createHash('sha1').update(key).digest('hex').slice(0,20);

/* new prediction records for legs whose game has not started and that are not already in the ledger */
function newPredictions(existingIds,legs,{now,kickoff,model,season}){
  const out=[];
  for(const l of legs){
    if(!l.rule)continue;
    const ko=kickoff[l.game]; if(!ko||now>=+new Date(ko))continue;  // never after kickoff
    const mv=l.v||model, key=keyOf(l,mv), id=idOf(key);
    if(existingIds.has(id))continue;                                 // first forecast is kept; later ones are not written
    existingIds.add(id);
    out.push({id,key,model:mv,config:CONFIG_VERSION,ts:new Date(now).toISOString(),season,gid:l.game,kickoff:ko,
      market:l.type,team:l.team||null,pid:l.pid||null,player:l.pfull||l.player||null,stat:l.rule.stat,kind:l.rule.kind,line:l.rule.line,
      p:l.p,pRaw:l.model??l.p,pPush:l.push||0,fairMarket:l.fair??null,price:l.price??null,ev:l.ev??null,evShown:!!l.evShow,
      legKind:l.kind,mean:l.mean??null,median:l.median??null,sd:l.sd??null,quality:l.quality||null,label:l.label});
  }
  return out;
}

/* actual value of a forecast's statistic from derived game records; null = not final / not available; 'void' = did not play */
function actualFor(pred,recs){
  const team=recs.find(r=>r.gid===pred.gid&&r.abbr===pred.team), any=recs.find(r=>r.gid===pred.gid);
  if(!any)return null;
  if(pred.stat==='total')return any.pf+any.pa;
  if(pred.stat==='win'||pred.stat==='margin')return team?team.pf-team.pa:null;
  if(!team)return null;
  const p=team.players?.[pred.pid];
  if(!p)return 'void'; // no recorded participation: void, not a zero
  if(pred.stat==='td')return (p.rush?.td||0)+(p.rec?.td||0);
  const [cat,k]=pred.stat.split('.');
  const v=p[cat]?.[k];
  return v==null?0:v; // played, but no line in that category = zero (e.g. a RB with no catches)
}
function settleAll(preds,recs,prevSettlements){
  const last=new Map();for(const s of prevSettlements)last.set(s.id,s);
  const out=[];
  for(const pr of preds){
    const a=actualFor(pr,recs); if(a==null)continue;
    const result=a==='void'?'void':Odds.settle(a,pr.kind,pr.line);
    const prev=last.get(pr.id);
    if(prev&&prev.result===result&&prev.actual===a)continue;
    out.push({id:pr.id,at:new Date().toISOString(),actual:a,result,correction:!!prev,previous:prev?{actual:prev.actual,result:prev.result}:undefined});
  }
  return out;
}
const readJsonl=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];

if(require.main===module){
  const [cmd,dir,src]=process.argv.slice(2);
  fs.mkdirSync(dir,{recursive:true});
  if(cmd==='snapshot'){
    const {legs,kickoff,season,model}=JSON.parse(fs.readFileSync(src,'utf8'));
    const f=path.join(dir,`predictions-${season}.jsonl`);
    const ids=new Set(readJsonl(f).map(x=>x.id));
    const add=newPredictions(ids,legs,{now:Date.now(),kickoff,model,season});
    if(add.length)fs.appendFileSync(f,add.map(x=>JSON.stringify(x)).join('\n')+'\n');
    console.log(`ledger: ${add.length} new forecasts (${ids.size} total for ${season})`);
  }else if(cmd==='settle'){
    const recs=fs.readdirSync(path.join(src,'games')).filter(f=>/^\d{4}\.json$/.test(f)).flatMap(f=>JSON.parse(fs.readFileSync(path.join(src,'games',f),'utf8')));
    const preds=fs.readdirSync(dir).filter(f=>/^predictions-\d{4}\.jsonl$/.test(f)).flatMap(f=>readJsonl(path.join(dir,f)));
    const sf=path.join(dir,'settlements.jsonl');
    const add=settleAll(preds,recs,readJsonl(sf));
    if(add.length)fs.appendFileSync(sf,add.map(x=>JSON.stringify(x)).join('\n')+'\n');
    console.log(`ledger: ${add.length} settlements (${add.filter(x=>x.correction).length} corrections)`);
  }else{console.log('usage: snapshot|settle');process.exit(1)}
}
module.exports={keyOf,idOf,newPredictions,actualFor,settleAll,CONFIG_VERSION};
