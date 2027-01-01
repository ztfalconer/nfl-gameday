/* March Madness bracket engine. Pure functions, no page or network code, so Node can test them.
   Reads ESPN's scoreboard events and places every tournament game in a 63-game bracket. */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.MM=make()})(this,function(){
const SEEDS=[1,16,8,9,5,12,4,13,6,11,3,14,7,10,2,15];
const SEED_SLOT=Object.fromEntries(SEEDS.map((s,i)=>[s,i>>1]));       // seed -> first-round game inside its region (0-7)
const COUNT=[32,16,8,4,2,1];
const ROUND=['First Round','Second Round','Sweet 16','Elite Eight','Final Four','Championship'];
/* one row per season. pairs = which regions meet in the Final Four; the committee announces it on Selection Sunday,
   and the feed corrects it by itself as soon as a semifinal has teams */
const SEASONS={
  2026:{show:['2026-03-15','2026-04-08']},
  2027:{show:['2027-03-14','2027-04-08'],
    // shown until ESPN lists the game itself: Sweet 16 and Elite Eight day by region, then the Final Four and title game
    days:{Midwest:['Fri, Mar 26','Sun, Mar 28'],East:['Fri, Mar 26','Sun, Mar 28'],South:['Thu, Mar 25','Sat, Mar 27'],West:['Thu, Mar 25','Sat, Mar 27'],ff:['Sat, Apr 3','Mon, Apr 5']}},
};
const DEFAULT_PAIRS=[['Midwest','West'],['East','South']];

/* "NCAA Men's Basketball Championship - South Region - 1st Round" -> {rd,region}; null when it isn't the tournament */
function parseNote(s){
  s=String(s||'');
  if(!/NCAA.*(Championship|Tournament)|March Madness/i.test(s)||/women|NIT\b/i.test(s))return null;
  const region=(/(\w+)\s+Region/i.exec(s)||[])[1]||null, tail=s.split(/\s+-\s+/).slice(1).join(' - ')||s;
  const rd=/first four|opening round/i.test(tail)?-1:/1st round|first round/i.test(tail)?0:/2nd round|second round/i.test(tail)?1:/sweet\s*(16|sixteen)/i.test(tail)?2:
    /elite\s*(8|eight)/i.test(tail)?3:/final four|semifinal/i.test(tail)?4:/national championship|championship game|\bfinal\b/i.test(tail)?5:null;
  return rd==null?null:{rd,region:region&&region[0].toUpperCase()+region.slice(1).toLowerCase()};
}
function team(c){
  const t=c.team||{}, seed=c.curatedRank?.current, tbd=!c.id||+c.id<0||/^TBD$/i.test(t.abbreviation||'');
  return {id:String(c.id||''),seed:seed>=1&&seed<=16?seed:null,abbr:t.abbreviation||'TBD',name:t.shortDisplayName||t.displayName||t.abbreviation||'TBD',tbd,
    score:c.score==null||c.score===''?null:+(c.score.value??c.score),winner:!!c.winner,color:t.color||null,alt:t.alternateColor||null};
}
function parseEvent(ev){
  const c=ev.competitions?.[0]; if(!c)return null;
  const n=(c.notes||[]).map(x=>parseNote(x.headline)).find(Boolean); if(!n)return null;
  const st=ev.status?.type||c.status?.type||{};
  return {id:String(ev.id),date:ev.date,rd:n.rd,region:n.region,state:st.state||'pre',detail:st.shortDetail||'',off:/postpon|cancel/i.test(st.name||''),
    timeSet:c.timeValid!==false&&!/TBD/.test(st.shortDetail||''),net:String(c.broadcasts?.[0]?.names?.[0]||c.broadcast||'').split('/')[0],line:[c.odds?.[0]?.details,c.odds?.[0]?.overUnder!=null?'O/U '+c.odds[0].overUnder:''].filter(Boolean).join(' · '),teams:(c.competitors||[]).map(team)};
}

function build(events,opts={}){
  const P=(events||[]).map(parseEvent).filter(p=>p&&!p.off&&p.teams.length===2);
  // who is who: seed and region by team id, from the regional rounds
  const info={}; P.filter(p=>p.region).forEach(p=>p.teams.forEach(t=>{if(!t.tbd){const o=info[t.id]||(info[t.id]={region:p.region,seed:t.seed});if(o.seed==null)o.seed=t.seed}}));
  const seed=t=>t.seed??info[t.id]?.seed??null, reg=t=>info[t.id]?.region||null;
  // region layout: a semifinal with teams tells us the pairs
  let pairs=(opts.pairs||DEFAULT_PAIRS).map(p=>p.slice()); const all=pairs.flat();
  const semi=P.find(p=>p.rd===4&&p.teams.every(t=>!t.tbd&&reg(t)));
  if(semi){const a=semi.teams.map(reg), b=all.filter(r=>!a.includes(r)); if(new Set(a).size===2&&b.length===2){const keep=p=>p.slice().sort((x,y)=>all.indexOf(x)-all.indexOf(y)); pairs=a.includes(all[0])?[keep(a),b]:[b,keep(a)]}}
  const regions=pairs.flat(), G=COUNT.map((n,rd)=>Array.from({length:n},(_,g)=>({rd,g,id:null,date:null,state:'pre',detail:'',net:'',timeSet:false,teams:[null,null],win:-1,region:rd<4?regions[g>>(3-rd)]:null})));
  const opening=[], lost=[];
  for(const p of P){
    if(p.rd===-1){opening.push(p);continue}
    let g=-1, side=t=>0;
    if(p.rd<=3){
      const k=regions.indexOf(p.region), s=p.teams.map(seed).find(x=>x!=null);
      if(k>=0&&(s!=null||p.rd===3)){const q=s!=null?SEED_SLOT[s]:0;g=k*(8>>p.rd)+(q>>p.rd)}
      side=t=>{const s=seed(t);return s==null?null:p.rd===0?+(SEEDS.indexOf(s)%2):(SEED_SLOT[s]>>(p.rd-1))&1};
    }else if(p.rd===4){const r=p.teams.map(reg).find(Boolean);if(r)g=regions.indexOf(r)>>1;side=t=>{const r=reg(t);return r?regions.indexOf(r)&1:null}}
    else{g=0;side=t=>{const r=reg(t);return r?regions.indexOf(r)>>1:null}}
    if(g<0){lost.push(p);continue}
    const o=G[p.rd][g]; Object.assign(o,{id:p.id,date:p.date,state:p.state,detail:p.detail,net:p.net,timeSet:p.timeSet,line:p.line});
    let [a,b]=p.teams, sa=side(a), sb=side(b); if(sa===1||sb===0){[a,b]=[b,a]}
    o.teams=[a,b].map(t=>t&&!t.tbd?{...t,seed:seed(t)}:t&&t.abbr!=='TBD'?{...t}:null);
    if(p.state==='post')o.win=o.teams.findIndex(t=>t&&t.winner);
  }
  // winners move on even before ESPN fills in the next game
  for(let rd=1;rd<6;rd++)for(const o of G[rd])for(const k of [0,1]){const f=G[rd-1][2*o.g+k];if(f.win>=0&&(!o.teams[k]||o.teams[k].tbd)){const t=f.teams[f.win];o.teams[k]={...t,score:null,winner:false}}}
  const flat=G.flat(), live=flat.concat(opening).filter(x=>x.state==='in');
  const next=flat.filter(x=>x.state==='pre'&&x.id&&x.teams.every(t=>t&&!t.tbd)).sort((x,y)=>new Date(x.date)-new Date(y.date));
  opening.sort((x,y)=>new Date(x.date)-new Date(y.date));
  const started=G[0].some(x=>x.state!=='pre');
  return {regions,pairs,G,opening,live,next,lost,started,done:flat.filter(x=>x.win>=0).length,champion:G[5][0].win>=0?G[5][0].teams[G[5][0].win]:null,
    phase:!G[0].some(x=>x.id)?'empty':!started?(opening.some(x=>x.state!=='pre')?'opening':'before'):G[5][0].win>=0?'over':G[3].every(x=>x.win>=0)?'finalfour':'on'};
}

/* knocked-out team ids */
function out(m){const s=new Set();m.G.flat().forEach(x=>{if(x.win>=0){const t=x.teams[1-x.win];if(t)s.add(t.id)}});return s}
/* picks = six arrays of team ids (32,16,8,4,2,1), in bracket order. One point per correct pick. */
function tally(m,picks){
  const gone=out(m);let right=0,wrong=0,alive=0;
  const marks=picks.map((r,rd)=>r.map((id,g)=>{const x=m.G[rd][g];if(!id)return x.win>=0?(wrong++,'no'):'none';if(x.win>=0){const ok=x.teams[x.win].id===String(id);ok?right++:wrong++;return ok?'ok':'no'}if(gone.has(String(id)))return 'no';alive++;return 'up'}));
  return {right,wrong,best:right+alive,marks};
}
function rank(m,list){return list.map(p=>({...p,...tally(m,p.picks)})).sort((a,b)=>b.right-a.right||b.best-a.best||a.name.localeCompare(b.name))}

/* remote: columns 0-3 are the left side (first round to Elite Eight), 5-8 the right side mirrored.
   zones: tab (names on top), b (bracket), semi (0 left, 1 right), champ, next (Up next cards) */
const rdOf=c=>c<4?c:8-c, rowsIn=c=>16>>rdOf(c);
const toGame=f=>f.z==='b'?{rd:rdOf(f.c),g:(f.c<4?0:rowsIn(f.c))+f.r}:f.z==='semi'?{rd:4,g:f.i}:f.z==='champ'?{rd:5,g:0}:null;
const toFocus=(rd,g)=>rd===5?{z:'champ'}:rd===4?{z:'semi',i:g}:g<(16>>rd)?{z:'b',c:rd,r:g}:{z:'b',c:8-rd,r:g-(16>>rd)};
function move(f,d,o={}){
  const tabs=o.tabs||1, semis=!!o.semis, next=o.next||0, tab={z:'tab',i:o.view||0}, L=d==='left', R=d==='right';
  if(f.z==='tab')return d==='up'?f:d==='down'?(o.home||{z:'b',c:0,r:0}):{z:'tab',i:Math.max(0,Math.min(tabs-1,f.i+(R?1:-1)))};
  if(f.z==='next')return d==='up'?{z:'champ'}:d==='down'?f:{z:'next',i:Math.max(0,Math.min(next-1,f.i+(R?1:-1)))};
  if(f.z==='champ')return d==='up'?tab:d==='down'?(next?{z:'next',i:0}:f):semis?{z:'semi',i:R?1:0}:{z:'b',c:R?5:3,r:0};
  if(f.z==='semi')return d==='up'?{z:'b',c:f.i?5:3,r:0}:d==='down'?{z:'b',c:f.i?5:3,r:1}:(f.i===0)===R?{z:'champ'}:{z:'b',c:f.i?5:3,r:0};
  const {c,r}=f;
  if(d==='up')return r>0?{z:'b',c,r:r-1}:tab;
  if(d==='down')return r<rowsIn(c)-1?{z:'b',c,r:r+1}:f;
  if((c<4)===R)return c===3||c===5?(semis?{z:'semi',i:c===3?0:1}:{z:'champ'}):{z:'b',c:c+(R?1:-1),r:r>>1};
  return c===0||c===8?f:{z:'b',c:c+(R?1:-1),r:r*2};
}
/* where the highlight starts: the closest live game, else the next game, else the first box */
function home(m){
  if(m.phase==='over')return {z:'champ'};
  const lv=m.G.flat().filter(x=>x.state==='in').sort((x,y)=>Math.abs((x.teams[0]?.score||0)-(x.teams[1]?.score||0))-Math.abs((y.teams[0]?.score||0)-(y.teams[1]?.score||0)))[0]||m.next[0];
  return lv?toFocus(lv.rd,lv.g):{z:'b',c:0,r:0};
}
const season=now=>Object.keys(SEASONS).map(Number).find(y=>{const [a,b]=SEASONS[y].show;const d=now.toISOString().slice(0,10);return d>=a&&d<=b})||null;
return {SEEDS,SEED_SLOT,COUNT,ROUND,SEASONS,parseNote,parseEvent,build,out,tally,rank,move,home,toGame,toFocus,rowsIn,season};
});
