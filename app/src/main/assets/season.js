/* Lions season screen: per-game averages, trends and game logs built from each
   completed game's box score. Finished games are cached on the device, so after
   the first load only new games are fetched. */
(function(){
const TEAM_ID='8', TEAM='DET', TEAM_NAME='Lions';
const CACHE='fn-season-v1:';
let seasonData=null, loading=false, loadedAt=0;

const n=v=>{const x=parseFloat(v);return isFinite(x)?x:0};
const pair=v=>{const m=/^(\d+)[\/-](\d+)$/.exec(String(v||''));return m?[+m[1],+m[2]]:[0,0]};
const mmss=v=>{const m=/^(\d+):(\d+)$/.exec(String(v||''));return m?(+m[1])*60+(+m[2]):0};
const f1=x=>(Math.round(x*10)/10).toFixed(1);
const pct=x=>Math.round(x*100)+'%';
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- which games ---------- */
async function completedGames(){
  const out=new Map();
  const add=ev=>{const c=ev.competitions?.[0];if(!c)return;
    const done=c.status?.type?.completed??ev.status?.type?.completed;
    const ours=c.competitors?.some(t=>(t.team?.id||t.id)===TEAM_ID);
    const st=ev.seasonType?.type??ev.season?.type??c.type?.id;
    if(done&&ours&&String(st??'2')!=='1')out.set(ev.id,{id:ev.id,date:ev.date,week:ev.week?.number})};
  try{
    const j=await getJSON(API+'/teams/'+TEAM_ID+'/schedule');
    (j.events||[]).forEach(add);
  }catch(err){console.warn('schedule',err)}
  if(!out.size){ // fallback: the weekly scoreboards
    for(let w=1;w<=18;w++){
      try{const j=await getJSON(API+'/scoreboard?seasontype=2&week='+w);(j.events||[]).forEach(ev=>{ev.week=ev.week||{number:w};add(ev)})}catch(err){}
    }
  }
  return [...out.values()].sort((a,b)=>new Date(a.date)-new Date(b.date));
}

/* ---------- one game -> compact record ---------- */
function extract(g,sum){
  const comp=sum.header?.competitions?.[0]||{};
  const us=comp.competitors?.find(t=>t.id===TEAM_ID||t.team?.id===TEAM_ID);
  const them=comp.competitors?.find(t=>t!==us);
  if(!us||!them)return null;
  const rec={id:g.id,date:g.date,week:g.week||sum.header?.week,home:us.homeAway==='home',
    opp:them.team?.abbreviation,pf:n(us.score),pa:n(them.score),line:null,ou:null,team:{},allowed:{},players:{}};
  // closing line, from the team's point of view
  const pc=(sum.pickcenter||[]).find(p=>p.details)||sum.pickcenter?.[0];
  if(pc){
    rec.ou=pc.overUnder!=null?n(pc.overUnder):null;
    const m=/^([A-Z]{2,4})\s+([+-]?\d+(\.\d+)?)$/.exec(pc.details||'');
    if(m)rec.line=m[1]===TEAM?+m[2]:-(+m[2]);
    else if(/^(EVEN|PK|PICK)/i.test(pc.details||''))rec.line=0;
  }
  // team stats for both sides
  const bt=sum.boxscore?.teams||[];
  const get=(t,k)=>t?.statistics?.find(s=>s.name===k)?.displayValue;
  const pack=t=>{if(!t)return {};const td=pair(get(t,'thirdDownEff')),sk=pair(get(t,'sacksYardsLost')),pen=pair(get(t,'totalPenaltiesYards'));
    return {yds:n(get(t,'totalYards')),pass:n(get(t,'netPassingYards')),rush:n(get(t,'rushingYards')),fd:n(get(t,'firstDowns')),
      tdc:td[0],tda:td[1],to:n(get(t,'turnovers')),sacked:sk[0],pen:pen[1],top:mmss(get(t,'possessionTime'))}};
  rec.team=pack(bt.find(t=>t.team?.id===TEAM_ID));
  rec.allowed=pack(bt.find(t=>t.team?.id!==TEAM_ID));
  // players
  const side=sum.boxscore?.players?.find(p=>p.team?.id===TEAM_ID);
  for(const cat of side?.statistics||[]){
    const L=cat.labels||[], col=k=>L.indexOf(k);
    for(const a of cat.athletes||[]){
      const id=a.athlete?.id||a.athlete?.displayName; if(!id)continue;
      const p=rec.players[id]||(rec.players[id]={name:a.athlete?.shortName||a.athlete?.displayName,jersey:a.athlete?.jersey||'',pos:a.athlete?.position?.abbreviation||''});
      const v=k=>a.stats?.[col(k)];
      if(cat.name==='passing'){const ca=pair(v('C/ATT'));p.pass={c:ca[0],a:ca[1],yds:n(v('YDS')),td:n(v('TD')),int:n(v('INT'))}}
      if(cat.name==='rushing')p.rush={car:n(v('CAR')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
      if(cat.name==='receiving')p.rec={rec:n(v('REC')),tgt:n(v('TGTS')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
      if(cat.name==='defensive')p.def={tot:n(v('TOT')),sk:n(v('SACKS'))};
      if(cat.name==='interceptions')p.int={int:n(v('INT'))};
      if(cat.name==='kicking'){const fg=pair(v('FG')),xp=pair(v('XP'));p.kick={fgm:fg[0],fga:fg[1],xpm:xp[0],xpa:xp[1],pts:n(v('PTS')),lng:n(v('LONG'))}}
    }
  }
  return rec;
}
async function gameRecord(g){
  try{const c=localStorage.getItem(CACHE+g.id);if(c)return JSON.parse(c)}catch(err){}
  const sum=await getJSON(API+'/summary?event='+g.id);
  const rec=extract(g,sum);
  if(rec)try{localStorage.setItem(CACHE+g.id,JSON.stringify(rec))}catch(err){}
  return rec;
}

/* ---------- aggregate ---------- */
function build(games){
  const G=games.length, avg=f=>G?games.reduce((s,g)=>s+f(g),0)/G:0;
  const W=games.filter(g=>g.pf>g.pa).length, T=games.filter(g=>g.pf===g.pa).length;
  const split=h=>{const gs=games.filter(g=>g.home===h);return {w:gs.filter(g=>g.pf>g.pa).length,l:gs.filter(g=>g.pf<g.pa).length,pf:gs.length?gs.reduce((s,g)=>s+g.pf,0)/gs.length:0,pa:gs.length?gs.reduce((s,g)=>s+g.pa,0)/gs.length:0}};
  let ats=[0,0,0],ou=[0,0,0];
  games.forEach(g=>{
    if(g.line!=null){const m=g.pf-g.pa+g.line;ats[m>0?0:m<0?1:2]++;g.ats=m>0?'W':m<0?'L':'P'}
    if(g.ou!=null){const t=g.pf+g.pa-g.ou;ou[t>0?0:t<0?1:2]++;g.ouRes=t>0?'O':t<0?'U':'P'}
  });
  const ts=(o,k)=>avg(g=>g[o][k]||0);
  const third=o=>{const c=games.reduce((s,g)=>s+(g[o].tdc||0),0),a=games.reduce((s,g)=>s+(g[o].tda||0),0);return a?c/a:0};

  // players
  const P={};
  games.forEach((g,gi)=>{for(const [id,p] of Object.entries(g.players)){
    const q=P[id]||(P[id]={id,name:p.name,jersey:p.jersey,pos:p.pos,log:[]});q.name=p.name;q.jersey=p.jersey||q.jersey;
    q.log[gi]=p;}});
  const L=Object.values(P);
  const stat=(q,cat)=>{
    const gs=q.log.map(x=>x&&x[cat]).filter(Boolean); if(!gs.length)return null;
    const sum=k=>gs.reduce((s,x)=>s+(x[k]||0),0), last=games.map((_,i)=>q.log[i]?.[cat]||null);
    return {g:gs.length,sum,per:k=>sum(k)/gs.length,last,
      l3:k=>{const r=last.filter(Boolean).slice(-3);return r.length?r.reduce((s,x)=>s+(x[k]||0),0)/r.length:0},
      max:k=>Math.max(...gs.map(x=>x[k]||0))};
  };
  const tdGames=q=>q.log.filter(x=>x&&((x.rush?.td||0)+(x.rec?.td||0))>0).length;
  const played=q=>q.log.filter(Boolean).length;
  return {games,G,W,L:G-W-T,T,home:split(true),away:split(false),ats,ou,
    ppg:avg(g=>g.pf),papg:avg(g=>g.pa),tot:avg(g=>g.pf+g.pa),
    off:{yds:ts('team','yds'),pass:ts('team','pass'),rush:ts('team','rush'),fd:ts('team','fd'),third:third('team'),to:ts('team','to'),sacked:ts('team','sacked'),pen:ts('team','pen'),top:ts('team','top')},
    def:{yds:ts('allowed','yds'),pass:ts('allowed','pass'),rush:ts('allowed','rush'),fd:ts('allowed','fd'),third:third('allowed'),to:ts('allowed','to'),sacked:ts('allowed','sacked'),pen:ts('allowed','pen'),top:ts('allowed','top')},
    players:L,stat,tdGames,played};
}

/* ---------- render ---------- */
function logCells(s,k,avgv,n=8){
  const last=s.last.slice(-n);
  while(last.length<n)last.unshift(undefined);
  return last.map(x=>{if(x===undefined)return '<td class="lg"></td>';if(!x)return '<td class="lg dnp">–</td>';
    const v=x[k]||0;return `<td class="lg ${v>avgv*1.1?'up':v<avgv*0.9?'dn':''}">${v}</td>`}).join('');
}
function weeksHead(D,n=8){const gs=D.games.slice(-n);const pad=n-gs.length;return '<th class="lg"></th>'.repeat(pad)+gs.map(g=>`<th class="lg">${e(g.opp)}</th>`).join('')}
function tbl(title,cols,rows,D,logTitle){
  return `<table class="st"><caption>${title}<span>${logTitle} (oldest → latest)</span></caption><tr><th></th>${cols.map(c=>`<th>${c}</th>`).join('')}${weeksHead(D)}</tr>${rows.join('')}</table>`;
}
function nm(q){return `<td class="pn"><span class="jn">${e(q.jersey)}</span>${e(q.name)}</td>`}

function render(D){
  const el=document.getElementById('season');
  if(!D.G){el.innerHTML='<div class="none">No completed games yet</div>';return}
  const S=D.stat, rec=`${D.W}-${D.L}${D.T?'-'+D.T:''}`;
  const lastWk=D.games[D.games.length-1];
  // receiving
  const recv=D.players.map(q=>({q,s:S(q,'rec')})).filter(x=>x.s&&x.s.sum('rec')>=4).sort((a,b)=>b.s.per('yds')-a.s.per('yds')).slice(0,8);
  const recRows=recv.map(({q,s})=>{const tg=D.tdGames(q),pl=D.played(q);return `<tr>${nm(q)}<td>${s.g}</td><td>${f1(s.per('rec'))}</td><td>${f1(s.per('tgt'))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${s.max('yds')}</td><td>${s.sum('td')}</td><td class="b">${pct(tg/pl)}</td>${logCells(s,'yds',s.per('yds'))}</tr>`});
  // rushing
  const rush=D.players.map(q=>({q,s:S(q,'rush')})).filter(x=>x.s&&x.s.sum('car')>=8&&!(S(x.q,'pass')&&S(x.q,'pass').sum('a')>20)).sort((a,b)=>b.s.per('yds')-a.s.per('yds')).slice(0,4);
  const rushRows=rush.map(({q,s})=>{const tg=D.tdGames(q),pl=D.played(q);return `<tr>${nm(q)}<td>${s.g}</td><td>${f1(s.per('car'))}</td><td>${f1(s.sum('yds')/Math.max(1,s.sum('car')))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${s.max('lng')}</td><td>${s.sum('td')}</td><td class="b">${pct(tg/pl)}</td>${logCells(s,'yds',s.per('yds'))}</tr>`});
  // passing
  const pass=D.players.map(q=>({q,s:S(q,'pass')})).filter(x=>x.s&&x.s.sum('a')>=20).sort((a,b)=>b.s.sum('a')-a.s.sum('a')).slice(0,2);
  const passRows=pass.map(({q,s})=>`<tr>${nm(q)}<td>${s.g}</td><td>${f1(s.per('c'))}/${f1(s.per('a'))}</td><td>${pct(s.sum('c')/Math.max(1,s.sum('a')))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${f1(s.per('td'))}</td><td>${f1(s.per('int'))}</td><td>${s.max('yds')}</td>${logCells(s,'yds',s.per('yds'))}</tr>`);
  // defense + kicking one-liners
  const sacks=D.players.map(q=>({q,s:S(q,'def')})).filter(x=>x.s&&x.s.sum('sk')>0).sort((a,b)=>b.s.sum('sk')-a.s.sum('sk')).slice(0,4)
    .map(({q,s})=>`<b>${e(q.name)}</b> ${s.sum('sk')}`).join(' · ');
  const ints=D.players.map(q=>({q,s:S(q,'int')})).filter(x=>x.s&&x.s.sum('int')>0).sort((a,b)=>b.s.sum('int')-a.s.sum('int')).slice(0,3)
    .map(({q,s})=>`<b>${e(q.name)}</b> ${s.sum('int')}`).join(' · ');
  const k=D.players.map(q=>({q,s:S(q,'kick')})).filter(x=>x.s).sort((a,b)=>b.s.sum('pts')-a.s.sum('pts'))[0];
  const kick=k?`<b>${e(k.q.name)}</b> FG ${k.s.sum('fgm')}/${k.s.sum('fga')} · XP ${k.s.sum('xpm')}/${k.s.sum('xpa')} · ${f1(k.s.per('pts'))} pts/g · long ${k.s.max('lng')}`:'';

  const tr=(l,a,b,fmt=f1,better='hi')=>{const good=better==='hi'?a>=b:a<=b;return `<tr><td>${l}</td><td class="${good?'gd':'bd'}">${fmt(a)}</td><td>${fmt(b)}</td></tr>`};
  const t=s=>{s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
  const dots=D.games.slice(-8).map(g=>`<span class="gm ${g.pf>g.pa?'w':g.pf<g.pa?'l':''}"><i>${g.pf>g.pa?'W':g.pf<g.pa?'L':'T'}</i><small>${g.home?'':'@'}${e(g.opp)}</small><small>${g.pf}-${g.pa}</small><small class="${g.ats==='W'?'gd':g.ats==='L'?'bd':''}">${g.line!=null?(g.line>0?'+':'')+g.line:''}</small><small>${g.ouRes||''}</small></span>`).join('');

  el.innerHTML=`
  <div class="sl panel">
    <div class="ph"><span>${TEAM_NAME} season</span><span>${D.G} games${lastWk?.week?' · thru Wk '+e(lastWk.week):''}</span></div>
    <div class="recs">
      <div><b>${rec}</b><small>Record</small></div>
      <div><b>${D.home.w}-${D.home.l}</b><small>Home</small></div>
      <div><b>${D.away.w}-${D.away.l}</b><small>Away</small></div>
      <div><b>${D.ats[0]}-${D.ats[1]}${D.ats[2]?'-'+D.ats[2]:''}</b><small>ATS</small></div>
      <div><b>${D.ou[0]}-${D.ou[1]}${D.ou[2]?'-'+D.ou[2]:''}</b><small>Over-Under</small></div>
    </div>
    <div class="recs sm">
      <div><b>${f1(D.ppg)}</b><small>Pts for / g</small></div>
      <div><b>${f1(D.papg)}</b><small>Pts allowed / g</small></div>
      <div><b>${f1(D.tot)}</b><small>Avg total</small></div>
      <div><b>${(D.ppg-D.papg>0?'+':'')+f1(D.ppg-D.papg)}</b><small>Avg margin</small></div>
    </div>
    <div class="recs sm">
      <div><b>${f1(D.home.pf)}–${f1(D.home.pa)}</b><small>Home score</small></div>
      <div><b>${f1(D.away.pf)}–${f1(D.away.pa)}</b><small>Away score</small></div>
    </div>
    <table class="tt"><tr><th>Per game</th><th>${TEAM}</th><th>Opp</th></tr>
      ${tr('Total yards',D.off.yds,D.def.yds)}${tr('Passing yards',D.off.pass,D.def.pass)}${tr('Rushing yards',D.off.rush,D.def.rush)}
      ${tr('First downs',D.off.fd,D.def.fd)}${tr('3rd down',D.off.third,D.def.third,pct)}${tr('Turnovers',D.off.to,D.def.to,f1,'lo')}
      ${tr('Sacks taken',D.off.sacked,D.def.sacked,f1,'lo')}${tr('Penalty yards',D.off.pen,D.def.pen,f1,'lo')}${tr('Possession',D.off.top,D.def.top,t)}</table>
    <div class="ph" style="border-top:1px solid var(--line)"><span>Last ${Math.min(8,D.G)} games</span><span>score · line · O/U</span></div>
    <div class="gms">${dots}</div>
  </div>
  <div class="sr panel">
    ${passRows.length?tbl('Passing',['G','Cmp/Att','Cmp%','Yds/G','L3','TD/G','INT/G','High'],passRows,D,'Passing yards by game'):''}
    ${tbl('Receiving',['G','Rec/G','Tgt/G','Yds/G','L3','High','TD','ATD%'],recRows,D,'Receiving yards by game')}
    ${tbl('Rushing',['G','Car/G','YPC','Yds/G','L3','Long','TD','ATD%'],rushRows,D,'Rushing yards by game')}
    <div class="one"><span>Sacks</span>${sacks||'–'}</div>
    <div class="one"><span>INTs</span>${ints||'–'}</div>
    <div class="one"><span>Kicking</span>${kick||'–'}</div>
    <div class="note">L3 = last 3 games · ATD% = share of games played with a rushing or receiving TD · game cells: green 10%+ above his average, red 10%+ below</div>
  </div>`;
}

/* ---------- open / close ---------- */
async function load(){
  if(loading)return; loading=true;
  const el=document.getElementById('season');
  if(!seasonData)el.innerHTML='<div class="none">Building season stats…</div>';
  try{
    const list=await completedGames();
    const recs=[];
    for(let i=0;i<list.length;i+=3){ // a few at a time
      const part=await Promise.all(list.slice(i,i+3).map(g=>gameRecord(g).catch(()=>null)));
      recs.push(...part.filter(Boolean));
      if(!seasonData)el.innerHTML=`<div class="none">Building season stats… ${recs.length}/${list.length} games</div>`;
    }
    seasonData=build(recs);loadedAt=Date.now();render(seasonData);
  }catch(err){console.warn(err);if(!seasonData)el.innerHTML='<div class="none">Couldn’t load season stats</div>'}
  loading=false;
}
window.seasonOpen=()=>document.body.classList.contains('season');
window.openSeason=()=>{document.body.classList.add('season');if(seasonData)render(seasonData);if(!seasonData||Date.now()-loadedAt>30*60000)load()};
window.closeSeason=()=>document.body.classList.remove('season');
window.seasonBuild=build; window.seasonExtract=extract; // for testing
})();
