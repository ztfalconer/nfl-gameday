/* One-off check: what SharpAPI's free plan returns, and how it compares with the PropLine prices already saved */
const fs=require('fs'),K=process.env.SHARPAPI_KEY;if(!K){console.log('NO KEY: SHARPAPI_KEY is not set');process.exit(0)}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(p){await wait(5600);const r=await fetch('https://api.sharpapi.io/api/v1'+p,{headers:{'X-API-Key':K}});const t=await r.text();let j={};try{j=JSON.parse(t)}catch{}
  console.log('GET',p.slice(0,150),r.status,'limit',r.headers.get('x-ratelimit-limit'),'left',r.headers.get('x-ratelimit-remaining'),r.ok?'':t.slice(0,300));return j}
(async()=>{
  const acc=await get('/account');const a=acc.data||acc;console.log('account tier',a.tier||a.plan||Object.keys(a).join());
  for(const lg of ['nhl','nba','nfl','ncaaf','ncaab']){
    console.log('\n=====',lg);const ev=await get(`/events?league=${lg}&limit=200`),E=(ev.data||[]);
    console.log('events',E.length);if(E[0])console.log('event sample',JSON.stringify(E[0]).slice(0,900));
    const up=E.filter(e=>!(e.is_live)&&new Date(e.start_time||e.event_start_time||e.commence_time||0)>Date.now()).sort((x,y)=>new Date(x.start_time||x.event_start_time||x.commence_time)-new Date(y.start_time||y.event_start_time||y.commence_time));
    const pick=up.find(e=>/Red Wings|Pistons/.test(JSON.stringify(e)))||up[0];if(!pick)continue;const id=pick.id||pick.event_id;console.log('picked',id,pick.name||pick.away_team+' @ '+pick.home_team);
    let rows=[],cur='',n=0;do{const o=await get(`/odds?event_id=${encodeURIComponent(id)}&sportsbook=draftkings,fanduel&limit=200${cur?'&cursor='+encodeURIComponent(cur):''}`);rows.push(...(o.data||[]));n++;const pg=o.pagination||o.meta?.pagination||{};if(n===1)console.log('pagination',JSON.stringify(pg));cur=pg.has_more?pg.next_cursor:''}while(cur&&n<12);
    console.log('rows',rows.length,'in',n,'requests');const c={};for(const r of rows){const k=(r.sportsbook||r.book)+' '+(r.market_type||r.market);c[k]=(c[k]||0)+1}
    console.log(Object.entries(c).sort().map(x=>x.join(':')).join(' | '));
    const pp=rows.find(r=>/player/.test(r.market_type||r.market||''));console.log('main sample',JSON.stringify(rows[0]||null)?.slice(0,900));console.log('prop sample',JSON.stringify(pp||null)?.slice(0,1200));
  }})().catch(e=>console.log('ERR',e.message));
