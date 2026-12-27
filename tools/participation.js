/* Offensive snap counts per finished game (nflverse, free), used only for grading:
   a player who took a snap but recorded no stats has a real result of zero; a player with no snap is void.
   Writes <history-dir>/participation.json: {espnGameId:{espnPlayerId:snaps}}. Never read by the prediction model.
   Usage: node tools/participation.js <history-dir> [season ...] */
const fs=require('fs'),path=require('path');
const NV='https://github.com/nflverse/nflverse-data/releases/download';
function parseCSV(s){ // quoted fields, commas and newlines inside quotes
  const out=[];let row=[],f='',q=false;
  for(let i=0;i<s.length;i++){const c=s[i];
    if(q){if(c==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'){row.push(f);out.push(row);row=[];f=''}else if(c!=='\r')f+=c}
  if(f||row.length){row.push(f);out.push(row)}
  const h=out.shift();return out.filter(r=>r.length===h.length).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])));
}
const id=v=>{const n=parseInt(v,10);return n>0?String(n):null};
function build(snaps,players,games){
  const pfr=new Map();for(const p of players)if(p.pfr_id&&id(p.espn_id))pfr.set(p.pfr_id,id(p.espn_id));
  const gid=new Map();for(const g of games)if(id(g.espn))gid.set(g.game_id,id(g.espn));
  const out={};
  for(const s of snaps){const n=+s.offense_snaps,g=gid.get(s.game_id),p=pfr.get(s.pfr_player_id);if(!(n>0)||!g||!p||!/^(QB|RB|FB|HB|WR|TE)$/.test(s.position))continue;(out[g]=out[g]||{})[p]=n}
  return out;
}
const load=dir=>{try{return JSON.parse(fs.readFileSync(path.join(dir||'','participation.json'),'utf8'))}catch(e){return {}}};
module.exports={build,load,parseCSV};
if(require.main===module)(async()=>{
  const [dir,...ss]=process.argv.slice(2);const get=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u);return parseCSV(await r.text())};
  const seasons=ss.length?ss:[String(Math.max(...fs.readdirSync(path.join(dir,'games')).map(f=>parseInt(f,10)).filter(Boolean)))];
  const [players,games]=await Promise.all([get(`${NV}/players/players.csv`),get('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv')]);
  const all=load(dir);let n=0;
  for(const y of seasons){const b=build(await get(`${NV}/snap_counts/snap_counts_${y}.csv`),players,games);n+=Object.keys(b).length;Object.assign(all,b)}
  fs.writeFileSync(path.join(dir,'participation.json'),JSON.stringify(all));console.log(`participation: ${n} games`);
})().catch(e=>{console.log('::warning::participation not updated: '+e.message)}); // grading falls back to the last saved file
