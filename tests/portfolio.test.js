const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path');
const P=require('../tools/portfolio.js'), OH=require('../tools/lib/odds-history.js');
const recs=[{gid:'g1',abbr:'DET',opp:'GB',home:true,pf:27,pa:20,players:{p1:{n:'Alex One',rush:{car:15,yds:75,td:1}},p2:{n:'Bo Two',rec:{rec:3,tgt:5,yds:40,td:0}}}},
            {gid:'g1',abbr:'GB',opp:'DET',home:false,pf:20,pa:27,players:{}}];
const pred=o=>({gid:'g1',kickoff:'2030-01-01T18:00:00Z',ts:'2030-01-01T12:00:00Z',market:'PLY',team:'DET',pid:'p1',player:'Alex One',stat:'rush.yds',kind:'over',line:65.5,price:-110,p:0.6,ev:0.05,book:'DraftKings',label:'x',...o});
test('single bets settle from the box score: win pays at the recorded price, void returns the stake',()=>{
  assert.ok(Math.abs(P.settleSingle(pred(),recs).pnl-100*(100/110))<1e-9);
  assert.equal(P.settleSingle(pred({kind:'under'}),recs).pnl,-100);
  assert.equal(P.settleSingle(pred({pid:'p9',player:'Nobody'}),recs).result,'void');
});
test('parlay: a void leg drops out and the price is recomputed from the remaining legs',()=>{
  const par={legs:[{gid:'g1',team:'DET',pid:'p1',stat:'rush.yds',kind:'over',line:65.5,price:100},{gid:'g1',team:'DET',pid:'p9',stat:'td',kind:'atLeast',line:1,price:300}]};
  const s=P.settleParlay(par,recs);assert.equal(s.result,'win');assert.ok(Math.abs(s.pnl-100)<1e-9);
  par.legs.push({gid:'g1',team:'DET',pid:'p2',stat:'rec.rec',kind:'over',line:4.5,price:150});
  assert.equal(P.settleParlay(par,recs).pnl,-100);
});
test('closing-line value: same line uses the no-vig close; a moved line reports points gained',()=>{
  const c1=P.clvOf(pred({price:110}),{point:65.5,price:-120,otherPrice:100});
  const fair=(120/220)/((120/220)+(100/200));assert.ok(Math.abs(c1.clv-(fair*2.1-1))<1e-9);
  const c2=P.clvOf(pred({line:65.5}),{point:68.5,price:-110,otherPrice:-110});assert.equal(c2.moved,true);assert.equal(c2.points,3,'over 65.5 vs close 68.5 = 3 points better');
  const c3=P.clvOf(pred({market:'SPR',stat:'margin',line:-3.5,kind:'over'}),{point:2.5,price:-110,otherPrice:-110});assert.equal(c3.points,1,'+3.5 taken, +2.5 at close');
});
test('portfolio bets only the model-favoured side of a game line, once',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'pf'));
  const g=(team,kind,p)=>JSON.stringify({id:team+kind,gid:'g1',kickoff:'2030-01-01T18:00:00Z',ts:'2030-01-01T12:00:00Z',market:'SPR',team,stat:'margin',kind,line:team==='DET'?-3.5:3.5,price:-110,p,label:team});
  fs.writeFileSync(path.join(d,'predictions-2030.jsonl'),[g('DET','over',0.58),g('GB','over',0.42)].join('\n')+'\n');
  const T=P.compute({ledgerDir:d,recs,oddsRows:[],slate:[],games:{g1:{home:'DET',away:'GB'}}});
  assert.equal(T.strategies[0].bets,1);assert.equal(T.strategies[0].w,1,'DET won by 7, covered -3.5');
});
test('odds archive keeps only changed quotes',()=>{
  const last={},row={ts:'t',gid:'g1',src:'espn',book:'DraftKings',mkt:'spread',sel:'home',point:-3.5,price:-110};
  assert.equal(OH.changed([row],last).length,1);assert.equal(OH.changed([{...row,ts:'t2'}],last).length,0);assert.equal(OH.changed([{...row,point:-4}],last).length,1);
});
