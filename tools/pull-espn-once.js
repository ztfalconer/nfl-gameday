// One-time download of real ESPN scoreboards, used to test the bracket pages. Keeps only the fields the pages read.
const fs=require('fs'),B='https://site.api.espn.com/apis/site/v2/sports/';
const team=t=>({id:t.id,homeAway:t.homeAway,winner:t.winner,score:t.score,curatedRank:t.curatedRank,records:t.records?.map(r=>({type:r.type,summary:r.summary})),team:{id:t.team.id,abbreviation:t.team.abbreviation,location:t.team.location,displayName:t.team.displayName,shortDisplayName:t.team.shortDisplayName,color:t.team.color,alternateColor:t.team.alternateColor,logo:t.team.logo}});
const ev=e=>({id:e.id,date:e.date,name:e.name,shortName:e.shortName,season:e.season,week:e.week,status:e.status,competitions:e.competitions.map(c=>({id:c.id,date:c.date,timeValid:c.timeValid,neutralSite:c.neutralSite,notes:c.notes,venue:c.venue&&{fullName:c.venue.fullName,address:c.venue.address},broadcasts:c.broadcasts,broadcast:c.broadcast,status:c.status,competitors:c.competitors.map(team)}))});
const get=async u=>{const r=await fetch(B+u);console.log(r.status,u);if(!r.ok)throw new Error(r.status+' '+u);return r.json()};
const jobs={
 'mm-2026':'basketball/mens-college-basketball/scoreboard?groups=100&limit=200&dates=20260315-20260408',
 'cfp-2025':'football/college-football/scoreboard?groups=80&limit=200&dates=20251218-20260121',
 'cfp-2026':'football/college-football/scoreboard?groups=80&limit=200&dates=20261217-20270127',
 'nfl-2025':'football/nfl/scoreboard?limit=100&dates=20260110-20260209',
 'cfb-now':'football/college-football/scoreboard?groups=80&limit=400'};
(async()=>{fs.mkdirSync('mock/real',{recursive:true});let bad=0;
 for(const [k,u] of Object.entries(jobs))try{const d=await get(u);const o={leagues:d.leagues?.map(l=>({abbreviation:l.abbreviation,logos:l.logos?.slice(0,3).map(x=>x.href)})),events:(d.events||[]).map(ev)};fs.writeFileSync(`mock/real/${k}.json`,JSON.stringify(o));console.log(k,o.events.length)}catch(e){bad++;fs.writeFileSync(`mock/real/${k}.error.txt`,String(e))}
 for(const u of ['https://a.espncdn.com/i/teamlogos/ncaa/500-dark/9.png','https://a.espncdn.com/i/teamlogos/ncaa/500-dark/150.png'])console.log((await fetch(u)).status,u);
})();
