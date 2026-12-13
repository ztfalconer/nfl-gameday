/* Historical store: current season + up to 5 prior seasons of completed regular-season and postseason games.
   Usage: node tools/history.js <history-dir>
   Layout (history branch):
     raw/<season>/<gameId>.json.gz   trimmed ESPN summary (raw, never edited by hand)
     games/<season>.json             derived team-game records (rebuilt from raw every run)
     corrections.jsonl               append-only log of ESPN stat corrections
     manifest.json                   what was fetched and when
   Preseason games are not collected (excluded from the model by design). */
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
const {derive,trimRaw}=require('./lib/derive.js');
const ESPN='https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const DIR=process.argv[2]||'history-out';
const SEASONS_BACK=+(process.env.SEASONS_BACK||5);
const RECHECK_DAYS=21; // re-fetch recent games to catch ESPN corrections
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function J(u,tries=3){for(let i=0;i<tries;i++){try{const r=await fetch(u,{headers:{'User-Agent':'nfl-gameday-history'}});if(r.ok)return r.json();if(r.status===404)return null}catch(e){}await sleep(1200*(i+1))}throw new Error('failed '+u)}
async function pool(items,n,fn){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;try{await fn(items[k])}catch(e){console.log('::warning::'+e.message)}}}))}
const hash=o=>crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0,16);

(async()=>{
  fs.mkdirSync(path.join(DIR,'raw'),{recursive:true});fs.mkdirSync(path.join(DIR,'games'),{recursive:true});
  const manF=path.join(DIR,'manifest.json');
  let man={games:{}};try{man=JSON.parse(fs.readFileSync(manF,'utf8'))}catch(e){}
  const cur=await J(ESPN+'/scoreboard');
  const Y=cur.season.year, curType=cur.season.type, curWeek=cur.week?.number;
  const seasons=[];for(let y=Y-SEASONS_BACK;y<=Y;y++)seasons.push(y);
  // list completed games
  const list=[];
  for(const y of seasons){
    const weeks=[];
    const regLast=y<Y?18:(curType===2?curWeek:18);
    for(let w=1;w<=regLast;w++)weeks.push([2,w]);
    if(y<Y||curType===3)for(let w=1;w<=(y<Y?5:curWeek);w++)weeks.push([3,w]);
    await pool(weeks,4,async([t,w])=>{
      const sb=await J(`${ESPN}/scoreboard?dates=${y}&seasontype=${t}&week=${w}`);
      for(const ev of sb?.events||[]){
        const c=ev.competitions?.[0];
        if(!(c?.status?.type?.completed||ev.status?.type?.completed))continue;
        if(ev.season&&ev.season.year&&ev.season.year!==y)continue;
        list.push({gid:ev.id,season:y,stype:t,week:w,date:ev.date});
      }
    });
  }
  const now=Date.now();
  const todo=list.filter(g=>!man.games[g.gid]||(now-new Date(g.date))<RECHECK_DAYS*864e5);
  console.log(`seasons ${seasons.join(',')}: ${list.length} completed games; ${todo.length} to fetch or re-check`);
  const corrections=[];
  await pool(todo,6,async g=>{
    const s=await J(`${ESPN}/summary?event=${g.gid}`); if(!s)return;
    const raw=trimRaw(s), recs=derive(raw,g);
    if(recs.length!==2||!recs[0].t?.plays&&recs[0].t?.plays!==0){console.log('::warning::incomplete box score '+g.gid);}
    const h=hash(recs.map(r=>({pf:r.pf,pa:r.pa,t:r.t,players:r.players})));
    const prev=man.games[g.gid];
    if(prev&&prev.hash!==h)corrections.push({gid:g.gid,at:new Date().toISOString(),oldHash:prev.hash,newHash:h});
    if(!prev||prev.hash!==h){
      const d=path.join(DIR,'raw',String(g.season));fs.mkdirSync(d,{recursive:true});
      fs.writeFileSync(path.join(d,g.gid+'.json.gz'),zlib.gzipSync(JSON.stringify(raw)));
    }
    man.games[g.gid]={season:g.season,stype:g.stype,week:g.week,date:g.date,hash:h,fetched:prev?.fetched||new Date().toISOString(),checked:new Date().toISOString()};
  });
  if(corrections.length)fs.appendFileSync(path.join(DIR,'corrections.jsonl'),corrections.map(c=>JSON.stringify(c)).join('\n')+'\n');
  // rebuild derived records from raw (one file per season, deduplicated by game id)
  for(const y of seasons){
    const d=path.join(DIR,'raw',String(y)); if(!fs.existsSync(d))continue;
    const out=[];
    for(const f of fs.readdirSync(d).filter(f=>f.endsWith('.json.gz')).sort()){
      const gid=f.replace('.json.gz',''), m=man.games[gid]; if(!m)continue;
      const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(d,f))));
      out.push(...derive(raw,{gid,season:m.season,stype:m.stype,week:m.week,date:m.date}));
    }
    out.sort((a,b)=>new Date(a.date)-new Date(b.date)||a.gid.localeCompare(b.gid)||(a.home?-1:1));
    fs.writeFileSync(path.join(DIR,'games',y+'.json'),JSON.stringify(out));
    console.log(`season ${y}: ${out.length/2} games derived`);
  }
  man.lastRun=new Date().toISOString();man.currentSeason=Y;man.currentWeek=curWeek;man.seasons=seasons;
  fs.writeFileSync(manF,JSON.stringify(man));
  console.log(`corrections this run: ${corrections.length}`);
})().catch(e=>{console.log('::error::'+(e.stack||e));process.exit(1)});
