// One-time download of real ESPN scoreboards, used to test the bracket pages. Keeps only the fields the pages read.
const fs=require('fs'),B='https://site.api.espn.com/apis/site/v2/sports/';
const team=t=>({id:t.id,homeAway:t.homeAway,winner:t.winner,score:t.score,curatedRank:t.curatedRank,records:t.records?.map(r=>({type:r.type,summary:r.summary})),team:{id:t.team.id,abbreviation:t.team.abbreviation,location:t.team.location,displayName:t.team.displayName,shortDisplayName:t.team.shortDisplayName,color:t.team.color,alternateColor:t.team.alternateColor,logo:t.team.logo}});
const ev=e=>({id:e.id,date:e.date,name:e.name,shortName:e.shortName,season:e.season,week:e.week,status:e.status,competitions:e.competitions.map(c=>({id:c.id,date:c.date,timeValid:c.timeValid,neutralSite:c.neutralSite,notes:c.notes,venue:c.venue&&{fullName:c.venue.fullName,address:c.venue.address},broadcasts:c.broadcasts,broadcast:c.broadcast,status:c.status,competitors:c.competitors.map(team)}))});
const get=async u=>{const r=await fetch(B+u);console.log(r.status,u);if(!r.ok)throw new Error(r.status+' '+u);return r.json()};

const M='basketball/mens-college-basketball/scoreboard?',C='football/college-football/scoreboard?',N='football/nfl/scoreboard?';
const days=(a,b)=>{const o=[];for(let d=new Date(a+'T12:00Z');d<=new Date(b+'T12:00Z');d=new Date(+d+864e5))o.push(d.toISOString().slice(0,10).replace(/-/g,''));return o};
const save=(k,ev0,d)=>{fs.writeFileSync(`mock/real/${k}.json`,JSON.stringify({leagues:d?.leagues?.map(l=>({abbreviation:l.abbreviation,logos:l.logos?.slice(0,3).map(x=>x.href)})),events:ev0.map(ev)}));console.log(k,ev0.length)};
(async()=>{fs.mkdirSync('mock/real',{recursive:true});
 // which request shapes does ESPN accept?
 for(const u of [M+'groups=100&limit=200&dates=20260319-20260320',M+'groups=100&dates=20260319-20260320',M+'dates=20260319-20260320',M+'groups=100&limit=100&dates=20260317-20260406',M+'groups=100&limit=200&dates=202603',M+'groups=100&limit=200&dates=2026',M+'groups=100&limit=200&dates=20260319',M+'groups=100&seasontype=3&dates=2026',
   C+'groups=80&limit=200&seasontype=3&dates=2025',C+'groups=80&limit=200&seasontype=3&week=1&dates=2025',C+'groups=80&limit=200&seasontype=3&week=1',C+'groups=80&dates=20261218-20261219',C+'seasontype=3&week=999&dates=2025',C+'groups=80&limit=200&dates=20261230'])
  try{const d=await get(u);const e=d.events||[];console.log('   events',e.length,e[0]?.date,e[e.length-1]?.date)}catch(e){console.log('   '+e.message)}
 const byDay=async(base,a,b)=>{const m=new Map();for(const d of days(a,b))try{(await get(base+'&dates='+d)).events?.forEach(e=>m.set(e.id,e))}catch(e){console.log('   '+e.message)}return [...m.values()]};
 save('mm-2026',await byDay(M+'groups=100&limit=200','2026-03-17','2026-04-06'));
 for(const [k,a,b] of [['cfp-2025','2025-12-19','2026-01-20'],['cfp-2026','2026-12-18','2027-01-26']])save(k,(await byDay(C+'groups=80&limit=200',a,b)).filter(e=>/playoff/i.test(e.competitions[0].notes?.[0]?.headline||'')));
 save('nfl-2025',await byDay(N+'limit=100','2026-01-10','2026-02-08'));
})();
