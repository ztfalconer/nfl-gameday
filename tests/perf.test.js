const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path');
const P=require('../tools/lib/perf.js');
test('Wilson interval brackets the hit rate',()=>{const [lo,hi]=P.wilson(30,50);assert.ok(lo<0.6&&hi>0.6&&lo>0&&hi<1)});
test('ledger performance: pushes and voids excluded, latest settlement (correction) used, ROI only on priced forecasts',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'led'));
  const pr=(id,o)=>JSON.stringify({id,model:'v2',market:'PLY',stat:'rush.yds',p:0.6,mean:60,kickoff:'2026-12-01T18:00Z',price:null,...o});
  fs.writeFileSync(path.join(d,'predictions-2026.jsonl'),[pr('a'),pr('b'),pr('c'),pr('d',{market:'SPR',stat:'margin',price:-110,p:0.55,mean:null})].join('\n')+'\n');
  fs.writeFileSync(path.join(d,'settlements.jsonl'),[{id:'a',result:'win',actual:70},{id:'b',result:'push',actual:60},{id:'c',result:'void',actual:'void'},{id:'d',result:'win',actual:7},{id:'a',result:'loss',actual:40,correction:true}].map(x=>JSON.stringify(x)).join('\n')+'\n');
  const r=P.ledgerPerf(d), rush=r.rows.find(x=>x.market==='rushing yards'), spr=r.rows.find(x=>x.market==='spread');
  assert.equal(rush.n,1);assert.equal(rush.pushes,1);assert.equal(rush.voids,1);assert.equal(rush.hitRate,0,'correction (loss) replaces the original win');
  assert.equal(rush.priced,0);assert.equal(rush.roi,null,'no ROI without real prices');
  assert.equal(spr.priced,1);assert.ok(Math.abs(spr.roi-100/110)<1e-9);
});
