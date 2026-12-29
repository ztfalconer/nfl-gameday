/* SharpAPI (sharpapi.io): free plan, DraftKings + FanDuel, player props included, 12 requests a minute, prices 60 seconds behind. Stands in for PropLine when that
   runs low or is down, and prices the half-hour runs. Returns the same shapes as propline.js. A game takes 2-6 requests, an NBA game about 10 (200 prices a page). */
const B='https://api.sharpapi.io/api/v1',P=require('../../app/src/main/assets/preview-core.js');
const MAIN={basketball:['point_spread','total_points'],football:['point_spread','total_points'],hockey:['puck_line','total_goals']};
const MK={
  football:{player_passing_yards:'pass',player_rushing_yards:'rush',player_receiving_yards:'recy',player_receptions:'rec',anytime_touchdown_scorer:'td',first_touchdown_scorer:'td1',player_touchdowns:'td2',player_passing_touchdowns:'ptd',player_passing_completions:'cmp',player_passing_attempts:'att',player_interceptions:'int',player_rushing_attempts:'car','player_passing_+_rushing_yards':'pr','player_rushing_+_receiving_yards':'rr'},
  basketball:{player_points:'pts',player_rebounds:'reb',player_assists:'ast',player_made_threes:'thr','player_points_+_rebounds_+_assists':'pra','player_points_+_rebounds':'ptr','player_points_+_assists':'pta','player_rebounds_+_assists':'rta'},
  hockey:{anytime_goal_scorer:'gl',first_goal_scorer:'gl1',player_goals:'gl2',player_shots_on_goal:'sog',player_blocked_shots:'blk',player_saves:'sav',player_points:'pts',player_assists:'ast'}};
const LG={football_nfl:['nfl','football'],football_ncaaf:['ncaaf','football'],basketball_ncaab:['ncaab','basketball'],basketball_nba:['nba','basketball'],hockey_nhl:['nhl','hockey']};
const imp=v=>v<0?-v/(100-v):100/(100+v),slug=s=>String(s||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,''),nick=n=>String(n||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().split(' ').pop();
const good=(r,sp)=>(r.sportsbook==='draftkings'||r.sportsbook==='fanduel')&&r.odds_american!=null&&r.is_active!==false&&!r.is_stale_pregame_price&&!r.is_live&&(!r.market_segment||r.market_segment==='full_game');
/* two-sided numbers first, the book's own main one if it says so, else the pair priced nearest even */
const pair=(L,ka,kb,same)=>{let best=null;for(const a of L.filter(r=>r.selection_type===ka))for(const b of L.filter(r=>r.selection_type===kb&&same(a,r))){const d=(a.is_main_line&&b.is_main_line?0:10)+Math.abs(imp(a.odds_american)-imp(b.odds_american));if(!best||d<best.d)best={d,a,b}}return best};
/* rows -> {draftkings:{sp,ml,tot,at}, fanduel}. flip = the listed home team is ESPN's away team */
function lines(rows,sport,flip){const sp=LG[sport][1],[SP,TOT]=MAIN[sp],A=flip?'home':'away',H=flip?'away':'home',out={};
  for(const k of ['draftkings','fanduel']){const L=rows.filter(r=>r.sportsbook===k&&good(r)),m=t=>L.filter(r=>r.market_type===t),v=r=>r?[r.line,r.odds_american]:[null,null];
    const s=pair(m(SP),A,H,(a,b)=>a.line===-b.line),t=pair(m(TOT),'over','under',(a,b)=>a.line===b.line),ml=w=>m('moneyline').find(r=>r.selection_type===w)?.odds_american??null;
    const x={sp:{a:v(s?.a),h:v(s?.b)},ml:{a:ml(A),h:ml(H)},tot:{o:v(t?.a),u:v(t?.b)},at:null};if(s||t||x.ml.a!=null)out[k]=x}
  return out}
function props(rows,sport){const T=MK[LG[sport][1]],O={},G={};
  const at=(n,m)=>{const k=P.person(n)+'|'+m;return O[k]=O[k]||{p:n,m}};
  for(const r of rows){const t=T[r.market_type];if(!t||!good(r))continue;const n=r.player_name||(/^(td|gl)1?$/.test(t)&&/D\/ST|Defense/i.test(r.selection)?r.selection:null);if(!n)continue;const s=r.sportsbook==='draftkings'?'dk':'fd';
    if(/^(td|gl)2$/.test(t)){if(r.line===1.5&&r.selection_type==='over')at(n,t)[s]=[null,r.odds_american,null];continue}
    if(/^(td|gl)/.test(t)){if(r.selection_type!=='no')at(n,t)[s]=[null,r.odds_american,null];continue}
    if(r.line==null)continue;const k=P.person(n)+'|'+t+'|'+s;(G[k]=G[k]||{n,t,s,L:[]}).L.push(r)}
  const later=[],rungs=L=>{const m=new Map();for(const r of L)if(r.selection_type==='over')m.set(Math.ceil(r.line+.01),r.odds_american);return [...m].sort((a,b)=>a[0]-b[0]).flat()},lad=(g,x)=>{const v=rungs(g.L);if(v.length>2)(x.L=x.L||{})[g.s]=v};
  for(const g of Object.values(G)){const b=pair(g.L,'over','under',(a,c)=>a.line===c.line);if(b){const x=at(g.n,g.t);x[g.s]=[b.a.line,b.a.odds_american,b.b.odds_american];lad(g,x)}else later.push(g)}
  /* one-sided only = a ladder of "25+" milestones: the one nearest the other book's number, else nearest even */
  for(const g of later){const {n,t,s,L}=g;const o=L.filter(r=>r.selection_type==='over');if(!o.length)continue;const x=O[P.person(n)+'|'+t]||{},ok=s==='dk'?'fd':'dk',ref=x[ok]&&!x[ok+'n']?x[ok][0]:null;
    const r=o.sort((a,b)=>ref!=null?Math.abs(a.line-ref)-Math.abs(b.line-ref):Math.abs(imp(a.odds_american)-.5)-Math.abs(imp(b.odds_american)-.5))[0];
    // their free feed sometimes drops a player's main number and keeps only long shots; a blank is better than one of those
    if(ref!=null?Math.abs(r.line-ref)>Math.max(1,ref*.06):Math.abs(imp(r.odds_american)-.5)>.17)continue;
    Object.assign(at(n,t),{[s]:[r.line,r.odds_american,null],[s+'n']:Math.ceil(r.line)});lad(g,at(n,t))}
  return Object.values(O)}
/* ESPN names -> their event. Colleges by full name (their event id spells both, cut at 20 letters), leagues by nickname; a team plays once a day, so one full-name match, a partial one and the start time are enough. Two partial ones are not: Oregon is not Oregon State */
function find(list,ids,date,college){const near=e=>Math.abs(new Date(e.start_time)-new Date(date))<3*36e5;
  if(!college)for(const e of list||[]){if(!near(e))continue;const N=[nick(e.home_team),nick(e.away_team)];if(N.includes(nick(ids.an))&&N.includes(nick(ids.hn)))return {id:e.id,flip:N[0]===nick(ids.an)}}
  else for(const e of list||[]){if(!near(e))continue;const T=String(e.id).split('_').slice(1,3),is=(n,side,name)=>{const s=slug(n);return !!s&&(T.includes(s.slice(0,20))||slug(name)===s)};
    const ah=slug(ids.hn).startsWith(slug(e.home_team))||slug(e.home_team)===slug(ids.hn),aa=slug(ids.an).startsWith(slug(e.away_team)),fh=slug(ids.an).startsWith(slug(e.home_team)),fa=slug(ids.hn).startsWith(slug(e.away_team));
    const A=is(ids.an,0,e.away_team)||is(ids.an,0,e.home_team),H=is(ids.hn,0,e.home_team)||is(ids.hn,0,e.away_team);
    if(A&&H||A&&(ah||fa)||H&&(aa||fh))return {id:e.id,flip:(fh||fa)&&!(ah||aa)}}
  return null}
/* PropLine's list with only its holes filled: a price already there is never replaced */
const fill=(L,M)=>{const K=x=>P.person(x.p)+'|'+x.m,out=L.map(x=>({...x})),B=new Map(out.map(x=>[K(x),x]));for(const x of M||[]){const y=B.get(K(x));if(!y)out.push(x);else for(const s of ['dk','fd'])if(!y[s]&&x[s]){y[s]=x[s];if(x[s+'n'])y[s+'n']=x[s+'n'];if(x.L?.[s])y.L={...y.L,[s]:x.L[s]}}}return out};
/* is one of the two books missing from the lines, or from the props altogether? */
const holes=(lines,L,props)=>!lines.draftkings||!lines.fanduel||!!props&&['dk','fd'].some(s=>!L.some(x=>x[s]));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
/* gap = ms between requests: 5200 keeps a long job under 12 a minute; the live service asks for one game at a time and uses 0 */
function client(key,gap=5200){let last=0,n=0;
  const get=async p=>{for(let i=0;;i++){await wait(Math.max(0,last+gap-Date.now()));last=Date.now();n++;const r=await fetch(B+p,{headers:{'X-API-Key':key}}).catch(()=>({ok:false,status:0}));if(r.ok)return r.json();
    if(i>=2||!gap||r.status&&r.status!==429&&r.status<500)throw new Error('SharpAPI '+r.status);await wait(15e3)}};
  const all=async(p,max)=>{const rows=[];let cur='';for(let i=0;i<max;i++){const o=await get(p+(cur?'&cursor='+encodeURIComponent(cur):''));rows.push(...(o.data||[]));cur=o.pagination?.has_more&&o.pagination.next_cursor;if(!cur)break}return rows};
  return {used:()=>n,events:s=>all(`/events?league=${LG[s][0]}&limit=200`,4).then(L=>L.map(({id,home_team,away_team,start_time})=>({id,home_team,away_team,start_time}))),
    odds:(s,id)=>all(`/odds?event_id=${encodeURIComponent(id)}&sportsbook=draftkings,fanduel&limit=200&market=${encodeURIComponent(['moneyline',...MAIN[LG[s][1]],...Object.keys(MK[LG[s][1]])].join(','))}`,11)}}
module.exports={client,find,lines,props,fill,holes};
