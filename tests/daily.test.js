const test=require('node:test'), assert=require('node:assert/strict');
const Live=require('../tools/lib/v2-live.js');
const leg=(game,pid,p)=>({game,pid,p,label:pid,short:pid,type:'TD',team:'X',rule:{stat:'td',kind:'atLeast',line:1},price:null});
const vec=bits=>Uint8Array.from(bits);
test('same-game legs combine through the shared simulation; different games multiply',()=>{
  // game A: two perfectly correlated legs hitting in draws 0,1 of 4 -> joint 0.5; game B: leg hits 3 of 4 -> 0.75
  const c=[{leg:leg('A','a1',0.5),hits:vec([1,1,0,0]),n:4},{leg:leg('A','a2',0.5),hits:vec([1,1,0,0]),n:4},{leg:leg('B','b1',0.75),hits:vec([1,1,1,0]),n:4}];
  const {chosen,steps}=Live.greedyParlay(c,3);
  assert.equal(chosen.length,3);
  assert.ok(Math.abs(steps[2].p-0.5*0.75)<1e-12,'correlated pair keeps 0.5, times the independent game');
});
test('one leg per player',()=>{
  const c=[{leg:leg('A','a1',0.9),hits:vec([1,1,1,1]),n:4},{leg:{...leg('A','a1',0.8),label:'other'},hits:vec([1,1,1,0]),n:4}];
  assert.equal(Live.greedyParlay(c,2).chosen.length,1);
});
test('combined price only when every leg is priced and from different games',()=>{
  const mk=(g,pid,price)=>({leg:{...leg(g,pid,0.5),price},hits:vec([1,0,1,0]),n:4});
  const a=Live.dailyParlays([{n:4,td:[mk('A','p1',150),mk('B','p2',120)],yds:[]}],[2]).td[0];
  assert.ok(a.price!=null&&a.priceNote===null);
  const b=Live.dailyParlays([{n:4,td:[mk('A','p1',150),mk('A','p2',120)],yds:[]}],[2]).td[0];
  assert.equal(b.price,null);assert.ok(/same-game/.test(b.priceNote));
});
