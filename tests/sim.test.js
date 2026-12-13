const test=require('node:test'), assert=require('node:assert/strict');
const Sim=require('../tools/lib/sim.js');
// a minimal fitted-model stub with fixed projections
const fit={cfg:{sdMargin:13.5,sdTotal:10.5},lg:{cr:0.65,ypr:11,tdc:0.03,tdt:0.04},sig:{rush:5.5,rec:9,pass:10},conc:{tgt:20,car:15},
  game:()=>({margin:3,total:46,volume:{home:{passAtt:34,rushAtt:27},away:{passAtt:36,rushAtt:24}}})};
const P=(pid,o)=>({pid,carS:0,tgtS:0,attS:0,ypc:4.4,cr:0.66,ypr:11.5,tdC:0.035,tdT:0.045,...o});
const players={home:[P('qb',{attS:0.95,carS:0.08}),P('rb',{carS:0.55,tgtS:0.1}),P('wr',{tgtS:0.26}),P('te',{tgtS:0.18})],away:[P('qb2',{attS:0.95}),P('rb2',{carS:0.6,tgtS:0.08}),P('wr2',{tgtS:0.3})]};
const run=(seed,tuples)=>Sim.simulateGame({fit,gameId:'g',home:'H',away:'A',players,n:4000,seed,tuples});
test('simulation is reproducible with a seed',()=>{const a=run(42),b=run(42);assert.deepEqual([...a.stats.wr.recYds.slice(0,50)],[...b.stats.wr.recYds.slice(0,50)]);assert.deepEqual([...a.margin.slice(0,50)],[...b.margin.slice(0,50)])});
test('receptions never exceed targets; carries and targets within team attempts',()=>{const s=run(1);
  for(let i=0;i<s.n;i++){let car=0,tgt=0;for(const pid of ['qb','rb','wr','te']){const st=s.stats[pid];assert.ok(st.rec[i]<=st.tgt[i]);car+=st.car[i];tgt+=st.tgt[i]}assert.ok(tgt<=34+0);assert.ok(car<=27)}});
test('QB passing yards reconcile with team receiving yards (modeled receivers are part of it)',()=>{const s=run(2);
  for(let i=0;i<200;i++){const rec=['rb','wr','te'].reduce((a,p)=>a+s.stats[p].recYds[i],0);assert.ok(s.stats.qb.passYds[i]>=rec)}});
test('joint probability of a leg with itself equals its marginal; joint <= each marginal',()=>{const s=run(3);
  const A={pid:'wr',rule:{stat:'rec.yds',kind:'atLeast',line:50}},B={pid:'qb',rule:{stat:'pass.yds',kind:'atLeast',line:225}};
  const pa=Sim.joint(s,[A],'H').p,pb=Sim.joint(s,[B],'H').p,pab=Sim.joint(s,[A,B],'H').p;
  assert.equal(Sim.joint(s,[A,A],'H').p,pa);assert.ok(pab<=Math.min(pa,pb)+1e-12);
  assert.ok(pab>pa*pb,'QB and his receiver are positively linked through shared passing yards')});
test('joint probability reports a standard error that shrinks with more simulations',()=>{const A={pid:'wr',rule:{stat:'rec.yds',kind:'atLeast',line:50}};
  const small=Sim.simulateGame({fit,gameId:'g',home:'H',away:'A',players,n:500,seed:5}),big=run(5);assert.ok(Sim.joint(big,[A],'H').se<Sim.joint(small,[A],'H').se)});
test('unknown player -> no joint probability (never guessed)',()=>assert.equal(Sim.joint(run(6),[{pid:'nobody',rule:{stat:'rec.yds',kind:'atLeast',line:1}}],'H'),null));
test('team margin legs use the right side',()=>{const s=run(7);const h=Sim.joint(s,[{team:'H',rule:{stat:'margin',kind:'over',line:0}}],'H').p,a=Sim.joint(s,[{team:'A',rule:{stat:'margin',kind:'over',line:0}}],'H').p;assert.ok(Math.abs(h+a-1)<0.02)});
