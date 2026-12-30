const test=require('node:test'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('fs'),os=require('os');
/* the live service with its cache and the price feed stood in for */
async function setup(){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lw')),R=path.resolve(__dirname,'..').replace(/\\/g,'/');fs.writeFileSync(dir+'/w.mjs',fs.readFileSync(R+'/live/worker.js','utf8').replaceAll("'../tools","'"+R+'/tools').replace("'./timer.js'","'"+R+"/live/timer.js'"));
  const S=new Map(),calls=[];let left=600,price=170,down=false;const real=globalThis.fetch;
  globalThis.caches={default:{match:async r=>{const v=S.get(r.url);return v&&new Response(v)},put:async(r,x)=>{const t=await x.text();await new Promise(q=>setTimeout(q,5));S.set(r.url,t)}}};
  globalThis.fetch=async u=>{u=String(u);const J=(o,h)=>new Response(JSON.stringify(o),{headers:h});
    if(/espn/.test(u))return J({header:{competitions:[{date:new Date(Date.now()+864e5).toISOString(),competitors:[{homeAway:'away',id:'2',team:{displayName:'Buffalo Bills'}},{homeAway:'home',id:'15',team:{displayName:'Miami Dolphins'}}]}]}});
    calls.push(u);if(down)return new Response('',{status:403});
    if(/events$/.test(u))return J([{id:9,home_team_id:'espn.nfl:15',away_team_id:'espn.nfl:2',commence_time:new Date(Date.now()+864e5).toISOString()}],{'x-daily-remaining':String(left)});
    return J({id:9,home_team_id:'espn.nfl:15',away_team_id:'espn.nfl:2',bookmakers:[{key:'draftkings',markets:[{key:'h2h',outcomes:[{side:'home',price:850,book_outcome_id:'H1'},{side:'away',price:-1460}]},{key:'player_anytime_td',outcomes:[{name:'Ollie Gordon II',price,book_outcome_id:'T1'}]}]}]},{'x-daily-remaining':String(left)})};
  const W=(await import(pathToFileURL(dir+'/w.mjs'))).default,ask=async q=>{const w=[];const r=await W.fetch(new Request('https://s/live?sport=nfl&event=401873161'+q),{PROPLINE_KEY:'k'},{waitUntil:p=>w.push(p)});const j=await r.json();await Promise.all(w);return j};
  const older=m=>{for(const [k,v] of S)if(/px\//.test(k)){const o=JSON.parse(v);o.t-=m*6e4;S.set(k,JSON.stringify(o))}};
  return {ask,calls,older,set:o=>{if('left' in o)left=o.left;if('price' in o)price=o.price;if('down' in o)down=o.down},end:()=>{globalThis.fetch=real;delete globalThis.caches},odds:()=>calls.filter(u=>/odds/.test(u)).length}}
test('one answer is shared until it is older than the page asked for',async()=>{const s=await setup();try{
  let j=await s.ask('');assert.equal(j.props.find(x=>x.m==='td').dk[1],170);assert.equal(j.t,undefined);assert.equal(j.slips,undefined);assert.equal(s.odds(),1);
  s.set({price:175});s.older(5);assert.equal((await s.ask('&max=600')).props[0].dk[1],170);assert.equal(s.odds(),1);
  assert.equal((await s.ask('')).props[0].dk[1],175);assert.equal(s.odds(),2);
  j=await s.ask('&max=600&slips=1');assert.equal(j.slips.dk['ml|h'],'H1');assert.equal(s.odds(),2)}finally{s.end()}});
test('list pages stop when requests run low, the open game does not',async()=>{const s=await setup();try{s.set({left:100});await s.ask('');s.older(20);assert.equal((await s.ask('&max=600')).at!=null,true);assert.equal(s.odds(),1);await s.ask('');assert.equal(s.odds(),2)}finally{s.end()}});
test('feed down: a list page keeps the last answer',async()=>{const s=await setup();try{await s.ask('');s.older(20);s.set({down:true});assert.equal((await s.ask('&max=600')).props[0].dk[1],170)}finally{s.end()}});
test('the answer that fetched the prices carries the bet ids too',async()=>{const s=await setup();try{const j=await s.ask('&max=600&slips=1');assert.equal(j.slips?.dk['ml|h'],'H1');assert.equal(s.odds(),1)}finally{s.end()}});
