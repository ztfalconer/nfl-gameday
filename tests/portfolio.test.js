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
test('closing-line value: zero when the market does not move, whatever the margin',()=>{
  const same=P.clvOf(pred({price:-115,fairMarket:0.5}),{point:65.5,price:-115,otherPrice:-115});assert.ok(Math.abs(same.clv)<1e-9);
  const up=P.clvOf(pred({price:110,fairMarket:0.46}),{point:65.5,price:-120,otherPrice:100});
  const fair=(120/220)/((120/220)+(100/200));assert.ok(Math.abs(up.clv-(fair-0.46))<1e-9);
});
test('closing-line value: a moved line is converted to the bet line and signed for the side held',()=>{
  const c=(o,l)=>P.clvOf(pred({fairMarket:0.5,...o}),l);
  const a=c({line:65.5},{point:68.5,price:-110,otherPrice:-110});assert.equal(a.points,3);assert.ok(a.clv>0&&a.clv<0.1);
  assert.ok(c({line:65.5,kind:'under'},{point:68.5,price:-110,otherPrice:-110}).clv<0);
  assert.ok(c({stat:'rec.rec',line:3.5},{point:4.5,price:-110,otherPrice:-110}).clv>0.05);
  const s=c({market:'SPR',stat:'margin',line:-3.5},{point:2.5,price:-110,otherPrice:-110});assert.equal(s.points,1,'+3.5 taken, +2.5 at close');assert.ok(s.clv>0.02&&s.clv<0.04);
  assert.ok(c({market:'TOT',stat:'total',line:45.5,kind:'under'},{point:43.5,price:-110,otherPrice:-110}).clv>0);
  assert.equal(P.clvOf(pred({fairMarket:null}),{point:65.5,price:-110,otherPrice:null}).clv,null);
});
test('a snap with no box-score line is graded as zero; no snap stays void',()=>{
  const sn={g1:{p9:12}};
  assert.equal(P.settleSingle(pred({pid:'p9',stat:'td',kind:'atLeast',line:1}),recs,sn).result,'loss');
  assert.equal(P.settleSingle(pred({pid:'p9',stat:'rec.rec',kind:'under',line:0.5}),recs,sn).result,'win');
  assert.equal(P.settleSingle(pred({pid:'p8'}),recs,sn).result,'void');
  const Part=require('../tools/participation.js');
  assert.deepEqual(Part.build(Part.parseCSV('game_id,pfr_player_id,position,offense_snaps\nA,x,WR,5\nA,y,WR,0\nA,z,CB,3\n'),[{pfr_id:'x',espn_id:'11'},{pfr_id:'y',espn_id:'12.0'},{pfr_id:'z',espn_id:'13'}],[{game_id:'A',espn:'99'}]),{99:{11:5}});
});
test('portfolio bets only the model-favoured side of a game line, once',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'pf'));
  const g=(team,kind,p)=>JSON.stringify({id:team+kind,gid:'g1',kickoff:'2030-01-01T18:00:00Z',ts:'2030-01-01T12:00:00Z',market:'SPR',team,stat:'margin',kind,line:team==='DET'?-3.5:3.5,price:-110,p,label:team});
  fs.writeFileSync(path.join(d,'predictions-2030.jsonl'),[g('DET','over',0.58),g('GB','over',0.42)].join('\n')+'\n');
  const T=P.compute({ledgerDir:d,recs,oddsRows:[],slate:[],games:{g1:{home:'DET',away:'GB'}}});
  const all=T.strategies.find(x=>/Every priced/.test(x.name));assert.equal(all.bets,1);assert.equal(all.w,1,'DET won by 7, covered -3.5');
});
test('odds archive keeps only changed quotes',()=>{
  const last={},row={ts:'t',gid:'g1',src:'espn',book:'DraftKings',mkt:'spread',sel:'home',point:-3.5,price:-110};
  assert.equal(OH.changed([row],last).length,1);assert.equal(OH.changed([{...row,ts:'t2'}],last).length,0);assert.equal(OH.changed([{...row,point:-4}],last).length,1);
});

test('only the model the app serves is bet: V1 benchmark props are excluded',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'pf2'));
  const r=(model,p)=>JSON.stringify({id:model,gid:'g1',kickoff:'2030-01-01T18:00:00Z',ts:'2030-01-01T12:00:00Z',market:'PLY',team:'DET',pid:'p1',player:'Alex One',stat:'rush.yds',model,kind:'over',line:65.5,price:-110,p,fairMarket:0.5,pPush:0,label:model});
  fs.writeFileSync(path.join(d,'predictions-2030.jsonl'),[r('v1',0.7),r('v2',0.55)].join('\n')+'\n');
  const T=P.compute({ledgerDir:d,recs,oddsRows:[],slate:[],games:{},active:{rushYds:'v2'}});
  assert.equal(T.strategies.find(x=>/Every priced/.test(x.name)).bets,1);assert.equal(T.recent[0].label,'v2');
  const adj=T.strategies.find(s=>/^Main/.test(s.name));assert.equal(adj.bets,0,'0.35*0.55+0.65*0.5 = 0.5175 at -110 is not +EV');
});
test('book names from ESPN and The Odds API resolve to one spelling',()=>{
  assert.equal(OH.bookName('Draft Kings'),'DraftKings');assert.equal(OH.bookName('DraftKings'),'DraftKings');assert.equal(OH.bookName('FanDuel'),'FanDuel');
});

test('main portfolio excludes long-shot TDs and one-sided prices',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'pf3'));
  const td=(id,price)=>JSON.stringify({id,gid:'g1',kickoff:'2030-01-01T18:00:00Z',ts:'2030-01-01T12:00:00Z',market:'TD',team:'DET',pid:id,player:id,stat:'td',model:'v2',kind:'atLeast',line:1,price,p:0.4,fairMarket:null,pPush:0,label:id});
  fs.writeFileSync(path.join(d,'predictions-2030.jsonl'),[td('a',600),td('b',200)].join('\n')+'\n');
  const T=P.compute({ledgerDir:d,recs,oddsRows:[],slate:[],games:{},active:{anytimeTD:'v2'}});
  assert.equal(T.strategies[0].bets,0);assert.equal(T.strategies.find(x=>/\+500 or longer/.test(x.name)).bets,1);
});
