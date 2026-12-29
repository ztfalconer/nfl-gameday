const {test}=require('node:test');const assert=require('node:assert/strict');
const MM=require('../app/src/main/assets/mm-core.js'),F=require('../mock/mm-feed.js');
const B=(s,o)=>MM.build(F.feed(s).events,o), ab=t=>t&&t.abbr;
test('reads round and region from ESPN notes, and skips other events',()=>{
  const n="NCAA Men's Basketball Championship - ";
  assert.deepEqual(MM.parseNote(n+'South Region - 1st Round'),{rd:0,region:'South'});
  assert.deepEqual(MM.parseNote(n+'Midwest Region - Elite 8'),{rd:3,region:'Midwest'});
  assert.equal(MM.parseNote(n+'West Region - First Four').rd,-1);assert.equal(MM.parseNote(n+'West Region - Opening Round').rd,-1);
  assert.deepEqual(MM.parseNote(n+'National Championship'),{rd:5,region:null});assert.equal(MM.parseNote(n+'Final Four').rd,4);assert.equal(MM.parseNote(n+'National Semifinal').rd,4);
  assert.equal(MM.parseNote('NIT - Second Round'),null);assert.equal(MM.parseNote("NCAA Women's Basketball Championship - 1st Round"),null);assert.equal(MM.parseNote('Big Ten Tournament - Final'),null);
});
test('places all 32 first-round games, better seed on top, whatever order ESPN lists teams',()=>{
  const m=B('second');assert.equal(m.lost.length,0);
  Object.keys(F.R).forEach((r,k)=>{const t=F.R[r].split(' ');for(let g=0;g<8;g++){const x=m.G[0][m.regions.indexOf(r)*8+g];assert.deepEqual(x.teams.map(ab),[t[2*g],t[2*g+1]])}});
});
test('second round: live, final and upcoming games, and winners moved on',()=>{
  const m=B('second');assert.equal(m.phase,'on');assert.equal(m.done,35);assert.equal(m.live.length,2);
  assert.deepEqual(m.G[1][1].teams.map(t=>t.abbr+t.score),['ASU63','KU61']);
  assert.deepEqual(m.G[2][0].teams.map(ab),['HOU',undefined].map(x=>x||null));assert.deepEqual(m.G[2][6].teams.map(ab),[null,'ORE']);
  assert.ok(m.next.every(x=>x.rd===1));assert.equal(m.next.length,11);
});
test('before and during the Opening Round',()=>{
  const a=B('before');assert.equal(a.phase,'before');assert.equal(a.opening.length,6);assert.equal(a.G[0].filter(x=>x.id).length,32);assert.deepEqual(a.G[0][0].teams.map(ab),['HOU',null]);
  const b=B('opening');assert.equal(b.phase,'opening');assert.deepEqual(b.G[0][0].teams.map(ab),['HOU','NSU']);assert.equal(b.live.length,2);
});
test('Final Four and champion',()=>{
  const m=B('finalfour');assert.equal(m.phase,'finalfour');assert.equal(m.done,60);assert.deepEqual(m.G[4].map(x=>x.teams.map(ab)),[['MSU','MICH'],['DUKE','ARIZ']]);
  const o=B('over');assert.equal(o.phase,'over');assert.equal(o.champion.abbr,'MSU');assert.equal(o.done,63);
});
test('region pairs follow the semifinal ESPN lists, even if our setting is wrong',()=>{
  const m=B('over',{pairs:[['Midwest','East'],['South','West']]});
  assert.deepEqual(m.pairs.map(p=>p.slice().sort()),[['Midwest','West'],['East','South']]);assert.equal(m.champion.abbr,'MSU');assert.equal(m.lost.length,0);
  assert.deepEqual(m.G[4].map(x=>x.teams.map(ab).sort()).sort(),[['ARIZ','DUKE'],['MICH','MSU']]);
});
test('pick tally: right, wrong, best possible, and dead picks',()=>{
  const m=B('second'),w=F.RES, P=[0,1,2,3,4,5].map(r=>w[r].split(',').map(s=>F.ids(s.split(' ')[0])));
  let t=MM.tally(m,P);assert.deepEqual([t.right,t.wrong,t.best],[35,0,63]);
  const q=P.map(r=>r.slice());q[0][4]=F.ids('BYU');q[1][2]=F.ids('BYU');q[2][1]=F.ids('BYU');t=MM.tally(m,q);
  assert.deepEqual([t.right,t.wrong,t.best],[34,1,60]);assert.equal(t.marks[1][2],'no');assert.equal(t.marks[1][1],'up');
  const e=MM.tally(m,MM.COUNT.map(n=>Array(n).fill(null)));assert.deepEqual([e.right,e.best],[0,0]);
  assert.deepEqual(MM.rank(m,[{name:'B',picks:q},{name:'A',picks:P}]).map(x=>x.name),['A','B']);
});
test('remote: every box can be reached, and no move leaves the board',()=>{
  for(const semis of [false,true]){const o={tabs:4,view:0,semis,next:3,home:{z:'b',c:1,r:1}},seen=new Set(),q=[o.home];
    while(q.length){const f=q.pop(),k=JSON.stringify(f);if(seen.has(k))continue;seen.add(k);const g=MM.toGame(f);if(g){assert.ok(g.g>=0&&g.g<MM.COUNT[g.rd]);assert.deepEqual(MM.toFocus(g.rd,g.g),f)}for(const d of ['up','down','left','right'])q.push(MM.move(f,d,o))}
    assert.equal(seen.size,60+1+4+3+(semis?2:0))}
});
test('highlight starts on the closest live game',()=>{const m=B('second');assert.deepEqual(MM.home(m),{z:'b',c:1,r:1});assert.equal(MM.home(B('before')).z,'b');assert.deepEqual(MM.home(B('over')),{z:'champ'})});
test('a broken or empty feed gives an empty bracket, not a crash',()=>{
  for(const e of [undefined,[],[{}],[{id:1,competitions:[{notes:[{headline:"NCAA Men's Basketball Championship - East Region - 1st Round"}]}]}]]){const m=MM.build(e);assert.equal(m.phase,'empty');assert.equal(m.G.flat().length,63)}
});
test('tile season window',()=>{assert.equal(MM.season(new Date('2027-03-20T12:00Z')),2027);assert.equal(MM.season(new Date('2026-12-29T12:00Z')),null)});
