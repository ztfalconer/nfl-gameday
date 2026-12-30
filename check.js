const j=async(u,h)=>{const r=await fetch(u,{headers:h});return r.json()};
(async()=>{const H={'X-API-Key':process.env.PROPLINE_KEY.trim()},B='https://api.prop-line.com/v1';console.log('now',new Date().toISOString());
 const ev=(await j(B+'/sports/football_ncaaf/events',H)).filter(e=>/Utah Utes|Miami Hurr|Miami \(FL|Miami/.test(e.home_team+e.away_team));for(const e of ev)console.log('EV',JSON.stringify(e).slice(0,400));
 const e=ev.find(e=>/Utah/.test(e.home_team+e.away_team));const o=await j(`${B}/sports/football_ncaaf/events/${e.id}/odds?bookmakers=draftkings,fanduel&markets=h2h,spreads,totals`,H);
 for(const b of o.bookmakers)for(const m of b.markets)if((!m.line_type||m.line_type==='main')||m.key!=='totals'&&b.key==='fanduel')console.log('PL',b.key,m.key,m.line_type,m.period,m.suspended_at,m.last_update,m.outcomes.map(x=>[x.name,x.side,x.point,x.price].join(',')).join(' | '));
 const SH=require('./tools/lib/sharp.js'),sh=SH.client(process.env.SHARPAPI_KEY.trim(),0),L=await sh.events('football_ncaaf'),s=L.find(e=>/Utah$|Utah Utes/.test(e.home_team+'|'+e.away_team)||/Utah/.test(e.home_team+e.away_team)&&/Miami/.test(e.home_team+e.away_team));console.log('SH',JSON.stringify(s));
 for(const r of await sh.odds('football_ncaaf',s.id))if(/spread|moneyline/.test(r.market_type)&&(r.is_main_line||Math.abs(r.line||0)<3))console.log('SH',r.sportsbook,r.market_type,r.selection,r.selection_type,r.line,r.odds_american,r.is_main_line,r.market_segment);
})().catch(e=>console.log('fail',e.stack));
