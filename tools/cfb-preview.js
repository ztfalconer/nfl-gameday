/* Data for the playoff preview pages: DraftKings + FanDuel lines (The Odds API, 3 credits a run) and each team's record against the spread (ESPN, free).
   node tools/cfb-preview.js OUTDIR   env: ODDS_API_KEY, FORCE=1 to run even when no game is near. Separate from the NFL model and its data. */
const fs=require('fs'),path=require('path'),P=require('../app/src/main/assets/preview-core.js'),CFP=require('../app/src/main/assets/cfp-core.js');
const OUT=process.argv[2],KEY=process.env.ODDS_API_KEY,E='https://site.api.espn.com/apis/site/v2/sports/football/college-football',FLOOR=40;
const get=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u.replace(/apiKey=[^&]+/,'apiKey=***'));return r};
(async()=>{
  const year=CFP.season(new Date());if(!year)return console.log('no playoff right now');
  const file=path.join(OUT,'cfb.json'),old=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{games:{},ats:{}};
  const ev=(await (await get(CFP.feed(year))).json()).events||[], m=CFP.build(ev,year), up=m.next;
  if(!up.length)return console.log('no upcoming playoff games');
  const near=new Date(up[0].date)-Date.now()<48*36e5, d={...old,year,checked:new Date().toISOString()};
  // against the spread: read each remaining team's finished games once
  d.seen=old.seen||{};
  for(const t of up.flatMap(x=>x.teams)){
    const s=await (await get(`${E}/teams/${t.id}/schedule?seasontype=2`)).json(), L=d.seen[t.id]=d.seen[t.id]||{};
    const post=await (await get(`${E}/teams/${t.id}/schedule?seasontype=3`)).json().catch(()=>({}));
    for(const g of [...(s.events||[]),...(post.events||[])]){const c=g.competitions[0];if(L[g.id]||!c.status?.type?.completed)continue;
      try{const j=await (await get(`${E}/summary?event=${g.id}`)).json(),hc=j.header.competitions[0].competitors,me=hc.find(x=>x.id===t.id),op=hc.find(x=>x.id!==t.id);
        const pc=j.pickcenter?.find(x=>x.spread!=null)||j.pickcenter?.[0],sg=me.homeAway==='home'?1:-1;
        L[g.id]={margin:+me.score-+op.score,points:+me.score+ +op.score,line:pc?.spread!=null?pc.spread*sg:null,total:pc?.overUnder??null}}catch(e){console.log('skip',g.id,e.message)}}
    d.ats[t.id]={abbr:t.abbr,played:Object.keys(L).length,...P.record(Object.values(L))};console.log(t.abbr,JSON.stringify(d.ats[t.id]));
  }
  const recent=old.oddsAt&&Date.now()-new Date(old.oddsAt)<10*36e5&&up.every(x=>old.games?.[x.id]);   // don't pay twice for the same lines
  if(KEY&&!recent&&(near||process.env.FORCE)&&(old.credits==null||+old.credits>=FLOOR)){
    const r=await get(`https://api.the-odds-api.com/v4/sports/americanfootball_ncaaf/odds?apiKey=${KEY}&regions=us&markets=h2h,spreads,totals&oddsFormat=american&bookmakers=draftkings,fanduel`);
    const list=await r.json();d.credits=r.headers.get('x-requests-remaining');console.log('odds games',list.length,'credits left',d.credits);
    const name={};ev.forEach(e=>e.competitions[0].competitors.forEach(c=>name[c.id]=c.team.displayName));
    d.games={};for(const x of up){const e=ev.find(e=>e.id===x.id),c=e.competitions[0].competitors,a=c.find(q=>q.homeAway==='away'),h=c.find(q=>q.homeAway==='home');
      const b=P.apiGame(list,name[a.id],name[h.id]);if(b)d.games[x.id]=b;else console.log('no odds match',name[a.id],name[h.id],'|',list.map(g=>g.away_team+' @ '+g.home_team).join('; '))}
    d.oddsAt=new Date().toISOString();
  }
  fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(file,JSON.stringify(d));console.log('games with odds',Object.keys(d.games).length);
})().catch(e=>{console.error(String(e.message));process.exit(1)});
