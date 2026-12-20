/* Odds history: every observed price, stored append-only in the ledger branch (odds/odds-<season>.jsonl).
   A row is written only when a quote changes, so the file is a record of line movement.
   Row: {ts, gid, ko, src: 'espn'|'oddsapi', book, mkt, sel, point, price}
     mkt  : 'spread' | 'total' | 'ml' | Odds API prop key (player_rush_yds, ...)
     sel  : 'home'|'away' (spread, ml) | 'over'|'under' (total, props) | 'yes' (anytime TD); props carry `player`
   Closing quote = the last row before kickoff for the same (gid, book, mkt, player, sel). */
const fs=require('fs'),path=require('path');
const Odds=require('../../app/src/main/assets/odds.js');

const sideKey=r=>[r.gid,r.src,r.book,r.mkt,r.player||'',r.sel].join('|');
const quoteKey=r=>[r.gid,r.book,r.mkt,r.player||'',r.sel].join('|');   // across sources, for closing lines
const bookName=b=>{const k=String(b||'').toLowerCase().replace(/[^a-z]/g,'');return k==='draftkings'?'DraftKings':k==='fanduel'?'FanDuel':String(b||'')};
const normName=s=>String(s||'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z]/g,'');

/* ESPN game lines (parsed by core.parseOdds; provider is DraftKings in 2026) */
function espnRows(gm,ts){
  const o=gm.odds; if(!o)return [];
  const book=bookName(o.provider||'ESPN'), base={ts,gid:gm.id,ko:gm.date,src:'espn',book}, out=[];
  if(o.homeLine!=null){out.push({...base,mkt:'spread',sel:'home',point:o.homeLine,price:o.homeSpreadPx??null});out.push({...base,mkt:'spread',sel:'away',point:-o.homeLine,price:o.awaySpreadPx??null})}
  if(o.ou!=null){out.push({...base,mkt:'total',sel:'over',point:o.ou,price:o.overPx??null});out.push({...base,mkt:'total',sel:'under',point:o.ou,price:o.underPx??null})}
  if(o.mlHome!=null)out.push({...base,mkt:'ml',sel:'home',point:null,price:o.mlHome});
  if(o.mlAway!=null)out.push({...base,mkt:'ml',sel:'away',point:null,price:o.mlAway});
  return out;
}
/* Odds API event-odds response (player props), every bookmaker returned */
function propRows(gid,ko,ev,ts){
  const out=[];
  for(const b of ev?.bookmakers||[])for(const m of b.markets||[])for(const o of m.outcomes||[]){
    const player=o.description||o.name, sel=m.key==='player_anytime_td'?'yes':String(o.name||'').toLowerCase();
    if(!player||!['over','under','yes'].includes(sel))continue;
    out.push({ts,gid,ko,src:'oddsapi',book:bookName(b.title),mkt:m.key,player,sel,point:o.point??null,price:o.price});
  }
  return out;
}
/* Odds API featured game lines for many events at once; matched to ESPN games by full team names */
function gameLineRows(events,games,teams,ts){
  const out=[];
  for(const ev of events||[]){
    const gm=games.find(g=>teams[g.home]?.full===ev.home_team&&teams[g.away]?.full===ev.away_team); if(!gm)continue;
    for(const b of ev.bookmakers||[])for(const m of b.markets||[])for(const o of m.outcomes||[]){
      const base={ts,gid:gm.id,ko:gm.date,src:'oddsapi',book:bookName(b.title)};
      if(m.key==='h2h')out.push({...base,mkt:'ml',sel:o.name===ev.home_team?'home':'away',point:null,price:o.price});
      if(m.key==='spreads')out.push({...base,mkt:'spread',sel:o.name===ev.home_team?'home':'away',point:o.point,price:o.price});
      if(m.key==='totals')out.push({...base,mkt:'total',sel:String(o.name).toLowerCase(),point:o.point,price:o.price});
    }
  }
  return out;
}
/* keep only rows whose quote differs from the last stored quote of the same side */
function changed(rows,last){
  const out=[];
  for(const r of rows){if(r.price==null&&r.point==null)continue;const k=sideKey(r),p=last[k];
    if(p&&p.point===r.point&&p.price===r.price)continue;last[k]={point:r.point,price:r.price,ts:r.ts};out.push(r)}
  return out;
}
const readJsonl=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];
function load(dir){
  const d=path.join(dir||'','odds');if(!dir||!fs.existsSync(d))return [];
  return fs.readdirSync(d).filter(f=>/^odds-\d{4}\.jsonl$/.test(f)).flatMap(f=>readJsonl(path.join(d,f))).map(r=>({...r,book:bookName(r.book)}));
}
function append(dir,season,rows){
  if(!rows.length)return;const d=path.join(dir,'odds');fs.mkdirSync(d,{recursive:true});
  fs.appendFileSync(path.join(d,`odds-${season}.jsonl`),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
}
/* closing-snapshot markers: one line per game whose Odds API closing snapshot was actually fetched */
function appendCloses(dir,season,list){
  if(!list.length)return;const d=path.join(dir,'odds');fs.mkdirSync(d,{recursive:true});
  fs.appendFileSync(path.join(d,`closes-${season}.jsonl`),list.map(r=>JSON.stringify(r)).join('\n')+'\n');
}
function loadCloses(dir){
  const d=path.join(dir||'','odds'),m=new Map();if(!dir||!fs.existsSync(d))return m;
  for(const f of fs.readdirSync(d).filter(f=>/^closes-\d{4}\.jsonl$/.test(f)))for(const r of readJsonl(path.join(d,f)))if(!m.has(r.gid)||r.ts>m.get(r.gid))m.set(r.gid,r.ts);
  return m;
}
/* first and last pre-kickoff quote per side: opening (as first seen) and closing */
function openClose(rows){
  const m=new Map();
  for(const r of rows){if(r.ko&&+new Date(r.ts)>=+new Date(r.ko))continue;const k=quoteKey(r)+'|'+r.src;const e=m.get(k);
    if(!e)m.set(k,{first:r,last:r});else{if(r.ts<e.first.ts)e.first=r;if(r.ts>=e.last.ts)e.last=r}}
  return m;
}
/* line movement and DraftKings vs FanDuel for upcoming games (for the tracker screen) */
function movement(rows,games){
  const oc=openClose(rows), out=[];
  for(const g of games){
    const gm={gid:g.id,label:`${g.away} @ ${g.home}`,ko:g.date,lines:[]};
    for(const [mkt,sel] of [['spread','home'],['total','over'],['ml','home']]){
      const pick=src=>[...oc.entries()].filter(([k])=>k.startsWith(`${g.id}|`)&&k.includes(`|${mkt}||${sel}|`)&&k.endsWith('|'+src)).map(([,v])=>v);
      const espn=pick('espn')[0], api=pick('oddsapi');
      const dk=api.find(v=>/draftkings/i.test(v.last.book))||espn, fd=api.find(v=>/fanduel/i.test(v.last.book));
      if(!dk&&!fd)continue;
      gm.lines.push({mkt,sel,open:espn?{point:espn.first.point,price:espn.first.price,ts:espn.first.ts}:null,
        dk:dk?{point:dk.last.point,price:dk.last.price,ts:dk.last.ts}:null,fd:fd?{point:fd.last.point,price:fd.last.price,ts:fd.last.ts}:null});
    }
    if(gm.lines.length)out.push(gm);
  }
  return out;
}
/* prop quotes for one game: DraftKings vs FanDuel side by side, same line only */
function propCompare(rows,gid){
  const last=new Map();
  for(const r of rows){if(r.gid!==gid||r.src!=='oddsapi'||!r.player)continue;const k=[r.mkt,normName(r.player),r.sel,r.point,r.book].join('|');const e=last.get(k);if(!e||r.ts>=e.ts)last.set(k,r)}
  const by=new Map();
  for(const r of last.values()){const k=[r.mkt,normName(r.player),r.sel,r.point].join('|');const e=by.get(k)||{mkt:r.mkt,player:r.player,sel:r.sel,point:r.point};
    if(/draftkings/i.test(r.book))e.dk=r.price;if(/fanduel/i.test(r.book))e.fd=r.price;by.set(k,e)}
  return [...by.values()].filter(x=>x.dk!=null&&x.fd!=null);
}
module.exports={appendCloses,loadCloses,bookName,espnRows,propRows,gameLineRows,changed,load,append,openClose,movement,propCompare,normName,quoteKey};
