const fs=require('fs'),K=process.env.PROPLINE_KEY.trim(),B='https://api.prop-line.com/v1',ES='https://site.api.espn.com/apis/site/v2/sports/';
const J=async p=>{for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,350*2**i));const r=await fetch(B+p,{headers:{'X-API-Key':K}});if(r.ok)return r.json();if(r.status<500&&r.status!==429)return {err:r.status}}return {err:'busy'}},E=async u=>{const r=await fetch(ES+u);if(!r.ok)throw new Error(r.status+' '+u);return r.json()};
(async()=>{for(const [s,path,name] of [['basketball_nba','basketball/nba','Pistons'],['hockey_nhl','hockey/nhl','Red Wings']])try{
  const sb=await E(path+'/scoreboard'),pre=sb.events.filter(e=>e.status.type.state==='pre'),y=await E(path+'/scoreboard?dates='+new Date(Date.now()-864e5).toLocaleDateString('en-CA',{timeZone:'America/New_York'}).replace(/-/g,'')),post=y.events.find(e=>e.status.type.state==='post');
  const mine=pre.find(e=>e.name.includes(name))||pre[0],slim=j=>{for(const k of ['news','videos','article','standings','plays','winprobability','shotChart','gamepackageJSON','onIce','header_'])delete j[k];return j};
  fs.writeFileSync(`out/${path.split('/')[1]}.json`,JSON.stringify({board:sb,pre:slim(await E(`${path}/summary?event=${mine.id}`)),post:slim(await E(`${path}/summary?event=${post.id}`)),postEv:post}));
  console.log('\n##',s,'today',sb.events.length,mine.name);
  const ev=(await J(`/sports/${s}/events`)).filter(e=>new Date(e.commence_time)>Date.now()&&new Date(e.commence_time)-Date.now()<30*36e5);
  for(const e of ev){const mk=await J(`/sports/${s}/events/${e.id}/markets`),k=(Array.isArray(mk)?mk:[]).map(m=>m.key).filter(k=>/^player|goalie/.test(k));console.log(e.away_team,'@',e.home_team,e.away_team_id,e.home_team_id,e.commence_time,k.length)}
  const x=ev.find(e=>s==='hockey_nhl'?/Red Wings/.test(e.away_team+e.home_team):true);
  if(x){const keys=(await J(`/sports/${s}/events/${x.id}/markets`)).map(m=>m.key).filter(k=>/^player|goalie/.test(k));console.log(keys.join(','));fs.writeFileSync(`out/pl-${path.split('/')[1]}.json`,JSON.stringify(await J(`/sports/${s}/events/${x.id}/odds?bookmakers=draftkings,fanduel&markets=h2h,spreads,totals${keys.length?','+keys.join(','):''}`)))}
 }catch(err){console.log(s,err.message)}})().catch(e=>console.log(String(e.message).replace(K,'***')));
