const test=require('node:test'), assert=require('node:assert/strict');
const Live=require('../tools/lib/v2-live.js');
// a distribution with P(X>=k) known exactly
const dist=pmf=>({pAtLeast:t=>pmf.reduce((s,p,k)=>s+(k>=t?p:0),0)});
const base={game:'g',type:'PLY',team:'DET',player:'A. Player',pfull:'Alex Player',pid:'1',v:'v2',rule:{stat:'rec.rec'}};
test('half-point line: over wins at the next whole number, no push',()=>{
  const d=dist([0.1,0.2,0.3,0.2,0.2]); // P(X>=3)=0.4
  const l=Live.bookLeg(d,{point:2.5,over:-120,under:100,book:'DraftKings'},base);
  assert.equal(l.rule.kind,'under');assert.ok(Math.abs(l.p-0.6)<1e-12);assert.equal(l.push,0);assert.equal(l.price,100);
});
test('whole-number line: push probability split out and the side the model favours is chosen',()=>{
  const d=dist([0.1,0.1,0.2,0.3,0.3]); // P(X>=4)=0.3 over, P(X=3)=0.3 push, under 0.4
  const l=Live.bookLeg(d,{point:3,over:-110,under:-110,book:'DraftKings'},base);
  assert.equal(l.rule.kind,'under');assert.ok(Math.abs(l.push-0.3)<1e-12);assert.ok(Math.abs(l.p-0.4)<1e-12);
  assert.ok(Math.abs(l.fair-0.5)<1e-12,'vig removed from both posted sides');
  assert.ok(Math.abs(l.ev-(0.4*(100/110)-0.3))<1e-9,'EV counts pushes as stake returned');
});
test('one-sided or missing prices are not turned into fair probabilities',()=>{
  const d=dist([0.5,0.5]);
  assert.equal(Live.bookLeg(d,{point:0.5,over:-110,under:null},base),null);
});
