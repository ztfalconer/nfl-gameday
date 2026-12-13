const test=require('node:test'), assert=require('node:assert/strict');
const O=require('../app/src/main/assets/odds.js');
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

test('American to decimal',()=>{close(O.americanToDecimal(-110),1+100/110);close(O.americanToDecimal(150),2.5);close(O.americanToDecimal(100),2)});
test('decimal to American',()=>{assert.equal(O.decimalToAmerican(2.5),150);assert.equal(O.decimalToAmerican(1+100/110),-110)});
test('-110 implied probability = 52.38095%',()=>close(O.impliedProb(-110),0.5238095238,1e-9));
test('+150 implied probability = 40%',()=>close(O.impliedProb(150),0.4));
test('two -110 sides normalize to 50% each',()=>{const f=O.devig(-110,-110);close(f.a,0.5);close(f.b,0.5);close(f.overround,2*0.5238095238-1,1e-9)});
test('vig removal needs both sides',()=>{assert.equal(O.devig(-110,null),null);assert.equal(O.devig(null,null),null)});
test('52% at -110 has negative EV',()=>assert.ok(O.ev(-110,0.52)<0));
test('55% at -110 has +5% EV',()=>close(O.ev(-110,0.55),0.05,1e-9));
test('EV with pushes',()=>{ // win 50%, push 10%, loss 40% at +100 -> 0.5*1 - 0.4 = 0.10
  close(O.ev(100,0.5,0.1),0.10)});
test('missing price -> no EV, no implied probability',()=>{assert.equal(O.ev(null,0.6),null);assert.equal(O.impliedProb(undefined),null);assert.equal(O.ev('',0.6),null)});
test('break-even probability',()=>{close(O.breakEven(-110),0.5238095238,1e-9);close(O.breakEven(100,0.1),0.45)});
test('50+ yards includes exactly 50',()=>{assert.equal(O.settle(50,'atLeast',50),'win');assert.equal(O.settle(49,'atLeast',50),'loss')});
test('over 50 treats exactly 50 as a push',()=>{assert.equal(O.settle(50,'over',50),'push');assert.equal(O.settle(51,'over',50),'win');assert.equal(O.settle(49,'over',50),'loss')});
test('over 50.5 needs 51',()=>{assert.equal(O.settle(50,'over',50.5),'loss');assert.equal(O.settle(51,'over',50.5),'win')});
test('under rules',()=>{assert.equal(O.settle(50,'under',50),'push');assert.equal(O.settle(50,'under',50.5),'win')});
test('void when the outcome is missing',()=>assert.equal(O.settle(null,'over',50),'void'));
test('probabilities from samples sum to 1',()=>{const r=O.probsFromSamples([48,50,50,52,60],'over',50);close(r.win+r.push+r.loss,1);close(r.push,0.4);close(r.win,0.4)});
test('parlay price needs every price',()=>{assert.equal(O.parlayPrice([-110,null]),null);assert.equal(O.parlayPrice([100,100]),300)});
test('simulation standard error shrinks with n',()=>assert.ok(O.simSE(0.5,25000)<O.simSE(0.5,100)));
