const test=require('node:test'),assert=require('node:assert/strict'),L=require('../tools/lib/propline.js');
const mk=(key,outcomes,x={})=>({key,line_type:'main',period:null,suspended_at:null,outcomes,...x}),o=(side,name,point,price)=>({side,name,point,price,description:''});
const ev={home_team_id:'espn.ncaaf:254',away_team_id:'espn.ncaaf:2390',commence_time:'2026-12-31T00:30:00Z',bookmakers:[{key:'fanduel',markets:[mk('spreads',[o('home','Utah',10.5,-460),o('away','Miami Florida',-10.5,320)],{line_type:'alternate'}),mk('spreads',[o('home','Utah',1.5,-120),o('away','Miami Florida',-1.5,100)]),mk('totals',[o(null,'Over',61.5,-105),o(null,'Under',61.5,-115)]),
  mk('player_rush_yds',[{name:'Over',description:'Mark Fletcher Jr.',point:54.5,price:-114},{name:'Under',description:'Mark Fletcher Jr.',point:54.5,price:-114}]),mk('player_anytime_td',[{name:'Yes',description:'Mark Fletcher Jr.',price:-155},{name:'No',description:'Mark Fletcher Jr.',price:120}])]},{key:'draftkings',markets:[mk('player_anytime_td',[{name:'Yes',description:'Mark Fletcher (MIA)',price:-115}])]},{key:'bovada',markets:[]}]};
test('PropLine: main line only, matched by ESPN id, either side can be home',()=>{
  assert.equal(L.find([ev],{a:'2390',h:'254'},'2026-12-31T00:30Z'),ev);assert.equal(L.find([ev],{a:'2390',h:'61'},'2026-12-31T00:30Z'),undefined);
  const x=L.lines(ev,{a:'2390',h:'254'});assert.deepEqual(Object.keys(x),['fanduel']);assert.deepEqual(x.fanduel.sp,{a:[-1.5,100],h:[1.5,-120]});assert.deepEqual(x.fanduel.ml,{a:null,h:null});
  assert.deepEqual(L.lines(ev,{a:'254',h:'2390'}).fanduel.sp.a,[1.5,-120])});
test('PropLine props use the app format and ignore the No side',()=>{const p=L.props(ev,'9','k','t');
  assert.deepEqual(p.find(x=>x.m==='rush').fd,[54.5,-114,-114]);assert.equal(p.find(x=>x.m==='td').fd[1],-155);assert.equal(p.find(x=>x.m==='td').dk[1],-115);assert.equal(p.length,2)});
