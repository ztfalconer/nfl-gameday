/* PropLine (prop-line.com): free plan, 1,000 requests a day, one request = one game with every market. Used for the football playoff and basketball;
   the NFL model stays on The Odds API. Its events carry ESPN team ids, so games are matched by id, not by name. */
const B='https://api.prop-line.com/v1',BOOKS={draftkings:1,fanduel:1},P=require('../../app/src/main/assets/preview-core.js');
const tid=s=>String(s||'').split(':').pop();
const bare=n=>String(n||'').replace(/\s*\([^)]*\)\s*$/,'');   // DraftKings names arrive as "Braden Pegan (UTAH)"
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mains=b=>(b.markets||[]).filter(m=>(!m.line_type||m.line_type==='main')&&!m.period&&!m.suspended_at);
/* colleges and the NFL carry ESPN team ids; the NBA and NHL carry the leagues' own, so those match on the nickname (unique within a league) */
const nick=n=>String(n||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().split(' ').pop();
const isTeam=(ev,side,id,name)=>/^espn\./.test(ev[side+'_team_id']||'')?tid(ev[side+'_team_id'])===String(id):!!name&&nick(ev[side+'_team'])===nick(name);
/* one event -> the same shape Preview.apiGame returns. ids = ESPN {a,h} */
/* what a slip link needs: DraftKings' outcome id, FanDuel's market:selection. withIds adds them to lines() and props() (the live service does; the saved files stay small) */
const betId=(s,o)=>(s==='dk'?o?.book_outcome_id:o?.book_market_id&&o.book_outcome_id?o.book_market_id+':'+String(o.book_outcome_id).split(':').pop():null)||null;
function lines(ev,ids,withIds){const flip=isTeam(ev,'home',ids.a,ids.an)||isTeam(ev,'away',ids.h,ids.hn),A=flip?'home':'away',H=flip?'away':'home',out={};
  for(const b of ev.bookmakers||[]){if(!BOOKS[b.key])continue;const m=k=>mains(b).find(x=>x.key===k)?.outcomes||[],s=(k,v)=>m(k).find(o=>o.side===v),t=n=>m('totals').find(o=>o.name===n),pp=o=>o?[o.point,o.price]:[null,null];
    const x={sp:{a:pp(s('spreads',A)),h:pp(s('spreads',H))},ml:{a:s('h2h',A)?.price??null,h:s('h2h',H)?.price??null},tot:{o:pp(t('Over')),u:pp(t('Under'))},at:b.last_update};
    if(withIds){const q=o=>betId(SHORT[b.key],o);x.ids={'sp|a':q(s('spreads',A)),'sp|h':q(s('spreads',H)),'ml|a':q(s('h2h',A)),'ml|h':q(s('h2h',H)),'tot|o':q(t('Over')),'tot|u':q(t('Under'))}}
    if(x.sp.a[0]!=null||x.ml.a!=null||x.tot.o[0]!=null)out[b.key]=x}
  /* when the books' main numbers differ, the other book's price at the same number, from its alternates: alt.sp / alt.tot sit at the OTHER book's main number */
  const D=out.draftkings,F=out.fanduel;if(D&&F)for(const [me,ref] of [['fanduel',D],['draftkings',F]]){const x=out[me],b=ev.bookmakers.find(q=>q.key===me),all=k=>(b.markets||[]).filter(m=>m.key===k&&!m.period&&!m.suspended_at&&!m.team).flatMap(m=>m.outcomes||[]),q=o=>[o.point,o.price],id=o=>betId(SHORT[me],o);
    if(ref.sp.h[0]!=null&&x.sp.h[0]!==ref.sp.h[0]){const S=all('spreads'),a=S.find(o=>o.side===A&&o.point===ref.sp.a[0]),h=S.find(o=>o.side===H&&o.point===ref.sp.h[0]);if(a&&h){(x.alt=x.alt||{}).sp={a:q(a),h:q(h)};if(withIds)x.alt.ids={...x.alt.ids,'sp|a':id(a),'sp|h':id(h)}}}
    if(ref.tot.o[0]!=null&&x.tot.o[0]!==ref.tot.o[0]){const T=all('totals'),o=T.find(z=>z.name==='Over'&&z.point===ref.tot.o[0]),u=T.find(z=>z.name==='Under'&&z.point===ref.tot.o[0]);if(o&&u){(x.alt=x.alt||{}).tot={o:q(o),u:q(u)};if(withIds)x.alt.ids={...x.alt.ids,'tot|o':id(o),'tot|u':id(u)}}}}
  return out}
/* player props -> [{p, m, dk:[line,over,under], fd:[..], dkn/fdn}]. DraftKings lists college props as milestones ("100+ yards", over only) instead of over/unders:
   the milestone nearest the other book's line is kept (else the one priced nearest even) and dkn/fdn holds its number. A "100+" is an over 99.5. */
const MK={player_pass_yds:'pass',player_rush_yds:'rush',player_reception_yds:'recy',player_receptions:'rec',player_anytime_td:'td',player_pass_tds:'ptd',player_pass_completions:'cmp',player_pass_attempts:'att',player_pass_interceptions:'int',player_rush_attempts:'car',player_pass_rush_yds:'pr',player_rush_reception_yds:'rr',player_1st_td:'td1',player_2plus_td:'td2',
  player_points:'pts',player_rebounds:'reb',player_assists:'ast',player_threes:'thr',player_points_rebounds_assists:'pra',player_points_rebounds:'ptr',player_points_assists:'pta',player_rebounds_assists:'rta',
  player_goals:'gl',player_first_goal:'gl1',player_goals_2plus:'gl2',player_shots_on_goal:'sog',player_blocked_shots:'blk',goalie_saves:'sav'};
const HOOPS=/points|rebounds|assists|threes/,ICE=/goal|shots|saves/,keysFor=s=>/hockey/.test(s)?[...Object.keys(MK).filter(k=>ICE.test(k)),'player_points','player_assists'].join(','):Object.keys(MK).filter(k=>!ICE.test(k)&&HOOPS.test(k)===/basketball/.test(s)).join(','),SHORT={draftkings:'dk',fanduel:'fd'},imp=v=>v<0?-v/(100-v):100/(100+v);
function props(ev,withIds){const O={},alt={},I=(x,s,i,o)=>{if(withIds)(x[s+'i']=x[s+'i']||[null,null])[i]=betId(s,o)},at=(n,m)=>{const k=P.person(n)+'|'+m;return O[k]=O[k]||{p:n,m}};
  for(const b of ev.bookmakers||[]){const s=SHORT[b.key];if(!s)continue;
    for(const m of b.markets||[]){const t=MK[m.key];if(!t||m.period||m.suspended_at)continue;
      for(const o of m.outcomes||[]){const n=bare(o.description||o.name);if(!n||o.price==null)continue;
        if(/^(td|gl)/.test(t)){if(!/^no$/i.test(o.name)){at(n,t)[s]=[null,o.price,null];I(at(n,t),s,0,o)}continue}
        const mile=/^(\d+)\+/.exec(o.name);
        if(mile){const k=P.person(n)+'|'+t+'|'+s;(alt[k]=alt[k]||{n,t,s,L:[]}).L.push([+mile[1],o.price]);if(withIds)(alt[k].O=alt[k].O||{})[+mile[1]]=o;continue}
        if(m.line_type&&m.line_type!=='main'||o.point==null)continue;
        const x=at(n,t),same=x[s]&&x[s][0]===o.point,v=x[s]=same?x[s]:[o.point,null,null];const side=/^over/i.test(o.name)?1:2;if(!same)delete x[s+'i'];v[side]=o.price;I(x,s,side-1,o)}}}
  // L = every number a book offers, flat [number, over price, ...], a number meaning that many or more
  for(const {n,t,s,L,O:Q} of Object.values(alt)){const x=at(n,t);(x.L=x.L||{})[s]=[...L].sort((a,b)=>a[0]-b[0]).flat();if(x[s])continue;const other=x[s==='dk'?'fd':'dk'],ref=other&&!x[(s==='dk'?'fd':'dk')+'n']?other[0]:null;
    const [N,price]=L.sort((a,b)=>ref!=null?Math.abs(a[0]-.5-ref)-Math.abs(b[0]-.5-ref):Math.abs(imp(a[1])-.5)-Math.abs(imp(b[1])-.5))[0];x[s]=[N-.5,price,null];x[s+'n']=N;if(Q)I(x,s,0,Q[N])}
  return Object.values(O)}
function find(list,ids,date){return (list||[]).find(e=>{const on=(i,n)=>isTeam(e,'home',i,n)||isTeam(e,'away',i,n);return on(ids.a,ids.an)&&on(ids.h,ids.hn)&&Math.abs(new Date(e.commence_time)-new Date(date))<36*36e5})}
function client(key){let left=null;
  const get=async p=>{for(let i=0;;i++){await wait(300);const r=await fetch(B+p,{headers:{'X-API-Key':key}}).catch(()=>({ok:false,status:0}));if(r.ok){left=+(r.headers.get('x-daily-remaining')??NaN);return r.json()}
    if(i>=4||r.status&&r.status!==429&&r.status<500)throw new Error('PropLine '+r.status);await wait(1500*2**i)}};
  return {left:()=>left,events:s=>get(`/sports/${s}/events`),bulk:s=>get(`/sports/${s}/odds?bookmakers=draftkings,fanduel&markets=h2h,spreads,totals`),odds:(s,id,withProps)=>get(`/sports/${s}/events/${id}/odds?bookmakers=draftkings,fanduel&markets=h2h,spreads,totals${withProps?','+keysFor(s):''}&includeLinks=true&includeBookIds=true`)}}
/* each book's own id for every NFL line and common prop, so a page can open the bet on the book's slip.
   Keys: ml|h, sp|h|3.5 (that team's number), tot|o|40.5, person|rec|5 (five or more), person|rec|u4.5, person|td */
function slips(ev,ids){const flip=isTeam(ev,'home',ids.a,ids.an)||isTeam(ev,'away',ids.h,ids.hn),W=Object.fromEntries(Object.values(MK).filter(m=>!/^(td|gl)\d$/.test(m)).map(m=>[m,1])),out={};
  for(const b of ev.bookmakers||[]){const s=SHORT[b.key];if(!s)continue;const o=out[s]=out[s]||{},id=x=>s==='dk'?x.book_outcome_id:x.book_market_id&&x.book_outcome_id?x.book_market_id+':'+String(x.book_outcome_id).split(':').pop():null;
    const side=v=>(v==='home')!==flip?'h':'a',set=(k,x)=>{const v=id(x);if(v&&!o[k])o[k]=v};
    for(const m of b.markets||[]){if(m.period||m.suspended_at||m.team)continue;const main=!m.line_type||m.line_type==='main',t=MK[m.key];
      for(const x of m.outcomes||[]){if(x.price==null)continue;
        if(m.key==='h2h'){if(main&&x.side)set('ml|'+side(x.side),x)}
        else if(m.key==='spreads'){if(main&&x.side)set(`sp|${side(x.side)}|${x.point}`,x)}
        else if(m.key==='totals'){if(main)set(`tot|${/^over/i.test(x.name)?'o':'u'}|${x.point}`,x)}
        else if(W[t]){const n=P.person(bare(x.description||x.name));if(!n)continue;if(t==='td'||t==='gl'){if(!/^no$/i.test(x.name))set(n+'|'+t,x);continue}
          const mile=/^(\d+)\+/.exec(x.name);if(mile)set(`${n}|${t}|${mile[1]}`,x);else if(x.point!=null)set(/^over/i.test(x.name)?`${n}|${t}|${Math.floor(x.point)+1}`:`${n}|${t}|u${x.point}`,x)}}}}
  return out}
module.exports={client,find,lines,props,slips};
