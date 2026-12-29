/* PropLine (prop-line.com): free plan, 1,000 requests a day, one request = one game with every market. Used for the football playoff and basketball;
   the NFL model stays on The Odds API. Its events carry ESPN team ids, so games are matched by id, not by name. */
const B='https://api.prop-line.com/v1',BOOKS={draftkings:'DraftKings',fanduel:'FanDuel'},OH=require('./odds-history.js'),P=require('../../app/src/main/assets/preview-core.js');
const PROPS='player_pass_yds,player_rush_yds,player_reception_yds,player_receptions,player_anytime_td',tid=s=>String(s||'').split(':').pop();
const bare=n=>String(n||'').replace(/\s*\([^)]*\)\s*$/,'');   // DraftKings names arrive as "Braden Pegan (UTAH)"
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mains=b=>(b.markets||[]).filter(m=>(!m.line_type||m.line_type==='main')&&!m.period&&!m.suspended_at);
/* one event -> the same shape Preview.apiGame returns. ids = ESPN {a,h} */
function lines(ev,ids){const flip=tid(ev.home_team_id)===ids.a||tid(ev.away_team_id)===ids.h,A=flip?'home':'away',H=flip?'away':'home',out={};
  for(const b of ev.bookmakers||[]){if(!BOOKS[b.key])continue;const m=k=>mains(b).find(x=>x.key===k)?.outcomes||[],s=(k,v)=>m(k).find(o=>o.side===v),t=n=>m('totals').find(o=>o.name===n),pp=o=>o?[o.point,o.price]:[null,null];
    const x={sp:{a:pp(s('spreads',A)),h:pp(s('spreads',H))},ml:{a:s('h2h',A)?.price??null,h:s('h2h',H)?.price??null},tot:{o:pp(t('Over')),u:pp(t('Under'))},at:b.last_update};
    if(x.sp.a[0]!=null||x.ml.a!=null||x.tot.o[0]!=null)out[b.key]=x}
  return out}
function props(ev,gid,ko,ts){return P.propList(OH.propRows(gid,ko,{bookmakers:(ev.bookmakers||[]).filter(b=>BOOKS[b.key]).map(b=>({title:BOOKS[b.key],markets:mains(b).filter(m=>/^player_/.test(m.key)).map(m=>({...m,outcomes:(m.outcomes||[]).filter(o=>m.key!=='player_anytime_td'||!/^no$/i.test(o.name)).map(o=>({...o,description:bare(o.description),name:bare(o.name)}))}))}))},ts))}
function find(list,ids,date){return (list||[]).find(e=>{const x=[tid(e.home_team_id),tid(e.away_team_id)];return x.includes(ids.a)&&x.includes(ids.h)&&Math.abs(new Date(e.commence_time)-new Date(date))<36*36e5})}
function client(key){let left=null;
  const get=async p=>{for(let i=0;;i++){await wait(300);const r=await fetch(B+p,{headers:{'X-API-Key':key}}).catch(()=>({ok:false,status:0}));if(r.ok){left=+(r.headers.get('x-daily-remaining')??NaN);return r.json()}
    if(i>=4||r.status&&r.status!==429&&r.status<500)throw new Error('PropLine '+r.status);await wait(1500*2**i)}};
  return {left:()=>left,events:s=>get(`/sports/${s}/events`),odds:(s,id,withProps)=>get(`/sports/${s}/events/${id}/odds?bookmakers=draftkings,fanduel&markets=h2h,spreads,totals${withProps?','+PROPS:''}`)}}
module.exports={client,find,lines,props};
