const test=require('node:test'), assert=require('node:assert/strict');
const L=require('../tools/ledger.js');
const leg=(o)=>({game:'g1',type:'PLY',team:'DET',pid:'p1',player:'J. Gibbs',rule:{stat:'rush.yds',kind:'atLeast',line:50},p:0.6,kind:'milestone',...o});
const ko={g1:'2026-12-14T18:00:00Z'};
test('forecasts are written only before kickoff',()=>{
  const ids=new Set();
  assert.equal(L.newPredictions(ids,[leg()],{now:+new Date('2026-12-14T18:00:01Z'),kickoff:ko,model:'v1',season:2026}).length,0);
  assert.equal(L.newPredictions(ids,[leg()],{now:+new Date('2026-12-14T12:00:00Z'),kickoff:ko,model:'v1',season:2026}).length,1);
});
test('the first forecast is immutable: later runs do not overwrite it',()=>{
  const ids=new Set();
  const a=L.newPredictions(ids,[leg({p:0.6})],{now:+new Date('2026-12-14T10:00:00Z'),kickoff:ko,model:'v1',season:2026});
  const b=L.newPredictions(ids,[leg({p:0.9})],{now:+new Date('2026-12-14T12:00:00Z'),kickoff:ko,model:'v1',season:2026});
  assert.equal(a.length,1);assert.equal(b.length,0);assert.equal(a[0].p,0.6);
});
test('different models are recorded separately',()=>{
  const ids=new Set();const o={now:+new Date('2026-12-14T10:00:00Z'),kickoff:ko,season:2026};
  assert.equal(L.newPredictions(ids,[leg()],{...o,model:'v1'}).length,1);
  assert.equal(L.newPredictions(ids,[leg()],{...o,model:'v2'}).length,1);
});
const recs=[{gid:'g1',abbr:'DET',pf:24,pa:17,players:{p1:{rush:{car:15,yds:50,td:1}},p2:{rec:{rec:0,tgt:1,yds:0,td:0}}}},{gid:'g1',abbr:'CHI',pf:17,pa:24,players:{}}];
const pred=(o)=>({id:'x',gid:'g1',team:'DET',pid:'p1',stat:'rush.yds',kind:'atLeast',line:50,...o});
test('settlement: 50+ includes exactly 50',()=>assert.equal(L.settleAll([pred()],recs,[])[0].result,'win'));
test('settlement: over 50 pushes at exactly 50',()=>assert.equal(L.settleAll([pred({kind:'over'})],recs,[])[0].result,'push'));
test('settlement: player not in the box score is void, not zero',()=>assert.equal(L.settleAll([pred({pid:'p9'})],recs,[])[0].result,'void'));
test('settlement: played with zero yards counts as zero',()=>assert.equal(L.settleAll([pred({pid:'p2',stat:'rec.yds',kind:'atLeast',line:1})],recs,[])[0].result,'loss'));
test('settlement: spread and total from team scores',()=>{
  assert.equal(L.settleAll([pred({stat:'margin',kind:'over',line:6.5,pid:null})],recs,[])[0].result,'win');
  assert.equal(L.settleAll([pred({stat:'margin',kind:'over',line:7,pid:null})],recs,[])[0].result,'push');
  assert.equal(L.settleAll([pred({stat:'total',kind:'under',line:41,pid:null})],recs,[])[0].result,'push');
});
test('settlement: unchanged results are not re-written; corrections are appended and flagged',()=>{
  const first=L.settleAll([pred()],recs,[]);
  assert.equal(L.settleAll([pred()],recs,first).length,0);
  const corrected=[{...recs[0],players:{p1:{rush:{car:15,yds:49,td:1}}}},recs[1]];
  const c=L.settleAll([pred()],corrected,first);
  assert.equal(c.length,1);assert.equal(c[0].correction,true);assert.equal(c[0].previous.result,'win');assert.equal(c[0].result,'loss');
});
test('settlement waits for the game',()=>assert.equal(L.settleAll([pred({gid:'g2'})],recs,[]).length,0));
