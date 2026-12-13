const test=require('node:test'), assert=require('node:assert/strict');
const C=require('../app/src/main/assets/core.js');
const g=(pf,pa,home,i)=>({id:'g'+i,date:new Date(Date.UTC(2026,8,7+7*i)).toISOString(),home,opp:'X',pf,pa,line:null,ou:null,
  team:{yds:350,pass:240,rush:110,fd:20,tdc:5,tda:12,to:1,sacked:2,pen:50,top:1800},allowed:{yds:330,pass:220,rush:110,fd:19,tdc:4,tda:12,to:1,sacked:2,pen:50,top:1800},
  players:{p1:{name:'A. Runner',full:'Alex Runner',rush:{car:15,yds:60+i*3,td:i%2,lng:20}},p2:{name:'B. Catcher',full:'Ben Catcher',rec:{rec:5,tgt:7,yds:55+i,td:0,lng:22}}}});
const A=C.season([0,1,2,3,4,5].map(i=>g(21+i,20,i%2===0,i))), H=C.season([0,1,2,3,4,5].map(i=>g(24,18+i,i%2===1,i)));
const lg=C.league({A,H});
test('parseOdds never invents -110',()=>{
  const o=C.parseOdds({details:'HOM -3',overUnder:44},'HOM','AWY');
  assert.equal(o.homeSpreadPx,null);assert.equal(o.awaySpreadPx,null);assert.equal(o.overPx,null);assert.equal(o.underPx,null);assert.equal(o.mlHome,null);
});
test('no game-line legs without real prices',()=>{
  const gm={id:'x',away:'AWY',home:'HOM',proj:C.project(A,H,lg),odds:C.parseOdds({details:'HOM -3',overUnder:44},'HOM','AWY')};
  const legs=C.gameLegs(gm,A,H,lg).filter(l=>l.type!=='PLY'&&l.type!=='TD');
  assert.equal(legs.length,0);
});
test('priced legs: EV from real price, fair only with both sides',()=>{
  const gm={id:'x',away:'AWY',home:'HOM',proj:C.project(A,H,lg),odds:C.parseOdds({details:'HOM -3',overUnder:44,overOdds:-110,underOdds:-110,homeTeamOdds:{moneyLine:-150,spreadOdds:-110},awayTeamOdds:{moneyLine:null,spreadOdds:-110}},'HOM','AWY')};
  const legs=C.gameLegs(gm,A,H,lg);
  const ml=legs.find(l=>l.type==='ML');
  assert.ok(ml&&ml.fair===null&&ml.edge===null,'one-sided moneyline has no vig-free probability');
  assert.ok(typeof ml.ev==='number','one-sided price still yields EV from the model probability');
  const spr=legs.filter(l=>l.type==='SPR');
  assert.equal(spr.length,2);
  spr.forEach(l=>{assert.ok(l.fair>0&&l.fair<1);assert.ok(l.push>0,'whole-number spread has a push chance');assert.ok(l.p+l.push<=1+1e-9)});
});
test('milestones carry no price, edge or EV',()=>{
  const gm={id:'x',away:'AWY',home:'HOM',proj:C.project(A,H,lg),odds:null};
  const ms=C.gameLegs(gm,A,H,lg).filter(l=>l.kind==='milestone');
  assert.ok(ms.length>0);
  ms.forEach(l=>{assert.equal(l.price,null);assert.equal(l.edge,null);assert.equal(l.ev,null)});
});
test('combined price only when every leg is priced and games differ',()=>{
  const a={game:'1',p:0.6,price:-110,evShow:false},b={game:'2',p:0.6,price:null},c={game:'1',p:0.6,price:-110};
  assert.equal(C.combine([a,b]).price,null);
  assert.equal(C.combine([a,c]).price,null,'same-game legs are never priced by multiplication');
  assert.ok(C.combine([a,{...a,game:'3'}]).price>0);
});
test('no "safest" labels and no same-game parlay yet',()=>{
  const legs=[1,2,3,4].flatMap(k=>[{game:'g'+k,type:'PLY',kind:'milestone',p:0.7,player:'P'+k,label:'x'},{game:'g'+k,type:'SPR',kind:'market',p:0.55,edge:0.03,price:-110,label:'y'}]);
  const ps=C.parlays(legs,{});
  assert.ok(ps.length>0);
  ps.forEach(p=>{assert.ok(!/safe|lock|guarantee/i.test(p.name+p.desc));assert.ok(!/same-game/i.test(p.name))});
});
test('sort options exist and differ from p+edge',()=>{
  const L=[{p:0.6,edge:0.01,ev:0.02,evShow:true},{p:0.55,edge:0.08,ev:0.10,evShow:true},{p:0.7,edge:null,ev:null}];
  assert.equal(C.topLegs(L,3,'prob')[0].p,0.7);
  assert.equal(C.topLegs(L,3,'ev')[0].ev,0.10);
  assert.equal(C.topLegs(L,3,'disagree')[0].edge,0.08);
});
