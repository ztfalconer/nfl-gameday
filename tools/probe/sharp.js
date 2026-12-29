/* One-off: same games from SharpAPI and PropLine at the same moment, saved compactly for a comparison */
const K=process.env.SHARPAPI_KEY,PL=require('../lib/propline.js').client(process.env.PROPLINE_KEY),z=require('zlib');
const wait=ms=>new Promise(r=>setTimeout(r,ms));let last=0;
async function get(p){await wait(Math.max(0,5300-(Date.now()-last)));last=Date.now();const r=await fetch('https://api.sharpapi.io/api/v1'+p,{headers:{'X-API-Key':K}});const t=await r.text();if(!r.ok){console.log(r.status,p.slice(0,120),t.slice(0,200));return {}}return JSON.parse(t)}
const W={nhl:['Red Wings','hockey_nhl'],nba:['Bulls','basketball_nba'],nfl:['Ravens','football_nfl'],ncaaf:['','football_ncaaf'],ncaab:['','basketball_ncaab']};
const nk=n=>String(n||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().split(' ').pop();
(async()=>{const out={};for(const [lg,[who,ps]] of Object.entries(W)){
  const E=((await get(`/events?league=${lg}&limit=200`)).data||[]).filter(e=>e.external_ids?.draftkings&&e.external_ids?.fanduel),P=await PL.events(ps);
  const soon=e=>new Date(e.start_time||e.event_start_time||e.commence_time);if(lg==='nhl'&&E[0])console.log('event keys',Object.keys(E[0]).join(),JSON.stringify({...E[0],external_ids:0}).slice(0,900));
  let e=null,p=null;for(const x of E.sort((a,b)=>soon(a)-soon(b))){const s=JSON.stringify([x.home_team,x.away_team,x.name]);if(who&&!s.includes(who))continue;if(lg==='ncaaf'&&!/Utah|Oregon|Indiana|Georgia|Ohio State|Texas|Notre Dame|Miami/.test(s))continue;
    const m=P.find(q=>{const S=s.toLowerCase();return S.includes(nk(q.home_team))&&S.includes(nk(q.away_team))||S.includes(String(q.home_team).toLowerCase().split(' ')[0])&&S.includes(String(q.away_team).toLowerCase().split(' ')[0])});if(m&&soon(x)>Date.now()){e=x;p=m;break}}
  if(!e){console.log(lg,'no shared game',E.length,P.length);continue}
  const id=e.id;let rows=[],cur='',n=0;
  const ms=(await get(`/events/${encodeURIComponent(id)}/markets?sportsbook=draftkings,fanduel`)).data;const ids=[...new Set((Array.isArray(ms)?ms:Object.values(ms||{}).flat()).map(m=>m.market_type||m.id||m.market||m))].filter(x=>typeof x==='string');
  const keep=ids.filter(k=>!/^(1st|2nd|3rd|4th|\d)/.test(k)&&(/^player_/.test(k)&&!/h2h|combo|either|longest|most/.test(k)||/^(anytime|first)_(touchdown|goal)_scorer$|^(moneyline|point_spread|puck_line|total_points|total_goals)$/.test(k)));
  console.log(lg,id,'| PropLine',p.away_team,'@',p.home_team,'| all markets',ids.length,'| keep',keep.join(' '));
  do{const o=await get(`/odds?event_id=${encodeURIComponent(id)}&sportsbook=draftkings,fanduel${keep.length?'&market='+encodeURIComponent(keep.join(',')):''}&limit=200${cur?'&cursor='+encodeURIComponent(cur):''}`);rows.push(...(o.data||[]));n++;cur=o.pagination?.has_more?o.pagination.next_cursor:''}while(cur&&n<14);
  console.log(lg,'rows',rows.length,'requests',n);
  const o=await PL.odds(ps,p.id,true);
  out[lg]={at:new Date().toISOString(),event:{id,home_team:e.home_team,away_team:e.away_team,home:e.home?.name,away:e.away?.name,start:soon(e)},n,rows:rows.map(({sportsbook,market_type,market_segment,selection,selection_type,team_side,player_name,line,odds_american,is_main_line,is_alternate_line,is_active,is_stale_pregame_price,price_updated_at})=>({sportsbook,market_type,market_segment,selection,selection_type,team_side,player_name,line,odds_american,is_main_line,is_alternate_line,is_active,is_stale_pregame_price,price_updated_at})),prop:o};
 }console.log('PropLine left',PL.left());const b=z.brotliCompressSync(JSON.stringify(out)).toString('base64');for(let i=0;i<b.length;i+=4000)console.log('B64 '+b.slice(i,i+4000))})().catch(e=>console.log('ERR',e.stack));
