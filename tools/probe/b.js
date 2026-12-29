const fs=require('fs'),S='https://www.sportslogos.net',wait=ms=>new Promise(r=>setTimeout(r,ms));
const get=async u=>{await wait(1500);const r=await fetch(u,{headers:{'user-agent':'nfl-gameday personal project (one-time logo fetch, credited)'}});console.log(r.status,u.slice(0,120));if(!r.ok)throw new Error(r.status);return r};
(async()=>{fs.mkdirSync('out',{recursive:true});
 const E='https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard',ev=[];for(const u of [E+'?groups=80&limit=400',E+'?seasontype=3&week=999&dates=2026',E+'?groups=80&limit=100&dates=20261230',E+'?groups=80&limit=100&dates=20270102']){const j=await (await fetch(u)).json();console.log('events',j.events?.length);ev.push(...(j.events||[]))}
 const notes=[...new Map(ev.map(e=>[e.id,e])).values()].filter(e=>e.status.type.state!=='post').map(e=>[e.id,e.shortName,e.competitions[0].notes?.[0]?.headline||'',e.status.type.state]);notes.forEach(n=>console.log('NOTE',n.join(' | ')));
 const list=await (await get(S+'/teams/list_by_year/682027/2027-NCAA-Bowls-Logos-By-Year/')).text();
 const L=[...new Map([...list.matchAll(/href="(\/logos\/view\/[^"]+\/([^"\/]+)-Logo\/2027\/Primary-Logo)"/g)].map(m=>[m[2],m[1]])).entries()];console.log('listed',L.length);
 const key=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/ (classic|game)$/,'').trim();const out={};
 for(const [n,href] of L){const k=key(n);const hit=notes.filter(x=>key(x[2]).includes(k));if(!hit.length)continue;
  try{const h=await (await get(S+href)).text();const pick=t=>{const m=[...t.matchAll(/https?:\/\/content\.sportslogos\.net\/logos\/[^"'\s)]+/g)].map(q=>q[0]);const f=m.filter(q=>/full/.test(q));return (f[0]||m[0])};
   const id=k.replace(/ bowl$/,'').replace(/ /g,'-');const src=pick(h),dk=h.match(/href="(\/logos\/view\/[^"]+Primary-Dark-Logo)"/)?.[1];console.log(id,src,'dark',dk||'-');
   const save=async(u,f)=>{const r=await get(u);const e=(u.match(/\.(\w{3,4})(\?|$)/)||[])[1]||'png';fs.writeFileSync('out/'+f+'.'+e,Buffer.from(await r.arrayBuffer()));return f+'.'+e};
   out[id]={name:n,games:hit.map(x=>x[0]),light:src&&await save(src,id)};
   if(dk&&/\/(20(1[89]|2\d))\/Primary-Dark/.test(dk)){const d=pick(await (await get(S+dk)).text());if(d)out[id].dark=await save(d,id+'-dark');out[id].darkPage=dk}}catch(e){console.log('skip',n,e.message)}}
 fs.writeFileSync('out/list.json',JSON.stringify({notes,out},null,1))})().catch(e=>console.log('ERR',e.stack));
