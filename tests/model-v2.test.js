const test=require('node:test'), assert=require('node:assert/strict');
const M=require('../tools/lib/model-v2.js');
const sum=a=>a.reduce((x,y)=>x+y,0);
test('negative binomial pmf sums to 1 and has the right mean',()=>{const p=M.nbPmf(12,6,200);assert.ok(Math.abs(sum(p)-1)<1e-6);assert.ok(Math.abs(p.reduce((s,v,k)=>s+k*v,0)-12)<1e-3)});
test('receptions can never exceed targets',()=>{const t=M.nbPmf(6,5,60),r=M.mixBinom(t,0.65);assert.ok(Math.abs(sum(r)-1)<1e-6);
  const mT=t.reduce((s,v,k)=>s+k*v,0),mR=r.reduce((s,v,k)=>s+k*v,0);assert.ok(mR<=mT+1e-9);assert.ok(Math.abs(mR-0.65*mT)<1e-3)});
test('zero opportunities means exactly zero yards',()=>{const o=new Float64Array([1]);const d=M.yardsDist(o,5,6,[],true);assert.equal(d.pAtLeast(0),1);assert.equal(d.pAtLeast(1),0)});
test('milestone probabilities are monotone in the threshold and within [0,1]',()=>{const d=M.yardsDist(M.nbPmf(15,6,80),4.5,5.5,[],true);let prev=1;
  for(const t of [0,20,40,60,80,100,150]){const p=d.pAtLeast(t);assert.ok(p>=0&&p<=1);assert.ok(p<=prev+1e-12);prev=p}});
test('ridge recovers home field and team effects on synthetic data',()=>{
  const teams=['A','B','C','D'],off={A:6,B:2,C:-3,D:-5},def={A:-4,B:0,C:2,D:2};const rows=[];let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647-0.5;
  for(let k=0;k<400;k++)for(const t of teams)for(const o of teams)if(t!==o){const h=(k+t.charCodeAt(0))%2?0.5:-0.5;rows.push({team:t,opp:o,h,y:22+off[t]+def[o]+2*h+rnd()*2,w:1})}
  const f=M.ridgeFit(rows,teams,0.01);assert.ok(Math.abs(f.hfa-2)<0.2);assert.ok(Math.abs((f.a('A')-f.a('D'))-11)<0.3)});
test('reproducible: same inputs give the same projection',()=>{const a=M.yardsDist(M.nbPmf(9,5,60),8,9,[],false).pAtLeast(60),b=M.yardsDist(M.nbPmf(9,5,60),8,9,[],false).pAtLeast(60);assert.equal(a,b)});
