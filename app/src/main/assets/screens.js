/* Full-screen pages: team season (any team), matchup & bets, suggested parlays.
   Season data comes from data.json, which a GitHub job rebuilds every 2 hours.
   If that file can't be reached, a team's season is built on the device from its box scores. */
(function(){
const DATA_URL='https://raw.githubusercontent.com/ztfalconer/nfl-gameday/data/data.json';
const C=window.Core;
let data=null, dataAt=0, dataLoading=null, cur=null; // cur = {kind,arg}
const el=()=>document.getElementById('season');
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const f1=x=>(Math.round(x*10)/10).toFixed(1);
const pct=x=>Math.round(x*100)+'%';
const am=x=>x==null?'':(x>0?'+':'')+x;
window.fitName=(full,short,max=17)=>full&&full.length<=max?full:(short||full||'');
const nmOf=q=>q.full||q.name;
const logoOf=abbr=>data?.teams?.[abbr]?.logo||`https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr).toLowerCase()}.png`;
const teamName=abbr=>data?.teams?.[abbr]?.name||abbr;

async function loadData(force){
  if(data&&!force&&Date.now()-dataAt<10*60000)return data;
  if(dataLoading)return dataLoading;
  dataLoading=(async()=>{
    try{const r=await fetch(DATA_URL+'?t='+Math.floor(Date.now()/300000),{cache:'no-store'});if(r.ok){data=await r.json();dataAt=Date.now();window.Home&&Home.isOpen()&&Home.render()}}
    catch(err){console.warn('data.json',err)}
    dataLoading=null;return data;
  })();
  return dataLoading;
}

/* ---------- fallback: build one team's games on the device ---------- */
const local={};
async function localGames(abbr){
  if(local[abbr])return local[abbr];
  const tid=abbr==='DET'?'8':null; if(!tid)return null;
  const j=await getJSON(API+'/teams/'+tid+'/schedule');
  const evs=(j.events||[]).filter(ev=>ev.competitions?.[0]?.status?.type?.completed);
  const recs=[];
  for(const ev of evs){
    let r=null;try{const c=localStorage.getItem('fn-g:'+ev.id+':'+tid);if(c)r=JSON.parse(c)}catch(x){}
    if(!r){try{r=C.extract(await getJSON(API+'/summary?event='+ev.id),tid,{id:ev.id,date:ev.date,week:ev.week?.number});if(r)localStorage.setItem('fn-g:'+ev.id+':'+tid,JSON.stringify(r))}catch(x){}}
    if(r)recs.push(r);
  }
  return local[abbr]={abbr,name:'Lions',games:recs};
}

/* ---------- team season ---------- */
function logCells(s,k,avgv,n=8){
  const last=s.last.slice(-n);while(last.length<n)last.unshift(undefined);
  return last.map(x=>{if(x===undefined)return '<td class="lg"></td>';if(!x)return '<td class="lg dnp">–</td>';
    const v=x[k]||0;return `<td class="lg ${v>avgv*1.1?'up':v<avgv*0.9?'dn':''}">${v}</td>`}).join('');
}
function weeksHead(D,n=8){const gs=D.games.slice(-n);return '<th class="lg"></th>'.repeat(n-gs.length)+gs.map(g=>`<th class="lg">${e(g.opp)}</th>`).join('')}
function tbl(title,cols,rows,D,logTitle){return `<table class="st"><caption>${title}<span>${logTitle} (oldest → latest)</span></caption><tr><th></th>${cols.map(c=>`<th>${c}</th>`).join('')}${weeksHead(D)}</tr>${rows.join('')}</table>`}
const shortOf=q=>{if(q.name&&q.name!==q.full)return q.name;const w=String(q.full||q.name||'').split(' ');return w.length>1?w[0][0]+'. '+w.slice(1).join(' '):q.full||q.name};
const nmCell=q=>`<td class="pn"><span class="jn">${e(q.jersey)}</span><span class="nm" data-short="${e(shortOf(q))}">${e(q.full||q.name)}</span></td>`;

function renderTeam(T,hint){
  const D=C.season(T.games), abbr=T.abbr, name=T.name||abbr;
  if(!D.G){el().innerHTML=`<div class="none">${e(name)}: no completed games yet</div>`;return}
  const S=D.stat, rec=`${D.W}-${D.L}${D.T?'-'+D.T:''}`, lastWk=D.games[D.games.length-1];
  const recv=D.players.map(q=>({q,s:S(q,'rec')})).filter(x=>x.s&&x.s.sum('rec')>=4).sort((a,b)=>b.s.per('yds')-a.s.per('yds')).slice(0,7);
  const recRows=recv.map(({q,s})=>`<tr>${nmCell(q)}<td>${s.g}</td><td>${f1(s.per('rec'))}</td><td>${f1(s.per('tgt'))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${s.max('yds')}</td><td>${s.sum('td')}</td><td class="b">${pct(D.tdGames(q)/D.played(q))}</td>${logCells(s,'yds',s.per('yds'))}</tr>`);
  const rush=D.players.map(q=>({q,s:S(q,'rush')})).filter(x=>x.s&&x.s.sum('car')>=8&&!(S(x.q,'pass')&&S(x.q,'pass').sum('a')>20)).sort((a,b)=>b.s.per('yds')-a.s.per('yds')).slice(0,3);
  const rushRows=rush.map(({q,s})=>`<tr>${nmCell(q)}<td>${s.g}</td><td>${f1(s.per('car'))}</td><td>${f1(s.sum('yds')/Math.max(1,s.sum('car')))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${s.max('lng')}</td><td>${s.sum('td')}</td><td class="b">${pct(D.tdGames(q)/D.played(q))}</td>${logCells(s,'yds',s.per('yds'))}</tr>`);
  const pass=D.players.map(q=>({q,s:S(q,'pass')})).filter(x=>x.s&&x.s.sum('a')>=20).sort((a,b)=>b.s.sum('a')-a.s.sum('a')).slice(0,2);
  const passRows=pass.map(({q,s})=>`<tr>${nmCell(q)}<td>${s.g}</td><td>${f1(s.per('c'))}/${f1(s.per('a'))}</td><td>${pct(s.sum('c')/Math.max(1,s.sum('a')))}</td><td class="b">${f1(s.per('yds'))}</td><td>${f1(s.l3('yds'))}</td><td>${f1(s.per('td'))}</td><td>${f1(s.per('int'))}</td><td>${s.max('yds')}</td>${logCells(s,'yds',s.per('yds'))}</tr>`);
  const lead=(cat,k,n)=>D.players.map(q=>({q,s:S(q,cat)})).filter(x=>x.s&&x.s.sum(k)>0).sort((a,b)=>b.s.sum(k)-a.s.sum(k)).slice(0,n).map(({q,s})=>`<b>${e(nmOf(q))}</b> ${s.sum(k)}`).join(' · ');
  const k=D.players.map(q=>({q,s:S(q,'kick')})).filter(x=>x.s).sort((a,b)=>b.s.sum('pts')-a.s.sum('pts'))[0];
  const kick=k?`<b>${e(nmOf(k.q))}</b> FG ${k.s.sum('fgm')}/${k.s.sum('fga')} · XP ${k.s.sum('xpm')}/${k.s.sum('xpa')} · ${f1(k.s.per('pts'))} pts/g · long ${k.s.max('lng')}`:'';
  const tr=(l,a,b,fmt=f1,better='hi')=>`<tr><td>${l}</td><td class="${(better==='hi'?a>=b:a<=b)?'gd':'bd'}">${fmt(a)}</td><td>${fmt(b)}</td></tr>`;
  const t=s=>{s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
  const dots=D.games.slice(-8).map(g=>`<span class="gm ${g.pf>g.pa?'w':g.pf<g.pa?'l':''}"><i>${g.pf>g.pa?'W':g.pf<g.pa?'L':'T'}</i><small>${g.home?'':'@'}${e(g.opp)}</small><small>${g.pf}-${g.pa}</small><small class="${g.ats==='W'?'gd':g.ats==='L'?'bd':''}">${g.line!=null?am(g.line):''}</small><small>${g.ouRes||''}</small></span>`).join('');
  el().innerHTML=`
  <div class="sl panel">
    <div class="ph"><span><img src="${logoOf(abbr)}" alt="">${e(name)} season</span><span>${D.G} games${lastWk?.week?' · thru Wk '+e(lastWk.week):''}</span></div>
    <div class="recs"><div><b>${rec}</b><small>Record</small></div><div><b>${D.home.w}-${D.home.l}</b><small>Home</small></div><div><b>${D.away.w}-${D.away.l}</b><small>Away</small></div>
      <div><b>${D.ats[0]}-${D.ats[1]}${D.ats[2]?'-'+D.ats[2]:''}</b><small>ATS</small></div><div><b>${D.ou[0]}-${D.ou[1]}${D.ou[2]?'-'+D.ou[2]:''}</b><small>Over-Under</small></div></div>
    <div class="recs sm"><div><b>${f1(D.ppg)}</b><small>Pts for / g</small></div><div><b>${f1(D.papg)}</b><small>Pts allowed / g</small></div><div><b>${f1(D.tot)}</b><small>Avg total</small></div><div><b>${(D.ppg-D.papg>0?'+':'')+f1(D.ppg-D.papg)}</b><small>Avg margin</small></div></div>
    <div class="recs sm"><div><b>${f1(D.home.pf)}–${f1(D.home.pa)}</b><small>Home score</small></div><div><b>${f1(D.away.pf)}–${f1(D.away.pa)}</b><small>Away score</small></div><div><b>${f1(D.l5pf)}–${f1(D.l5pa)}</b><small>Last 5</small></div></div>
    <table class="tt"><tr><th>Per game</th><th>${e(abbr)}</th><th>Opp</th></tr>
      ${tr('Total yards',D.off.yds,D.def.yds)}${tr('Passing yards',D.off.pass,D.def.pass)}${tr('Rushing yards',D.off.rush,D.def.rush)}
      ${tr('First downs',D.off.fd,D.def.fd)}${tr('3rd down',D.off.third,D.def.third,pct)}${tr('Turnovers',D.off.to,D.def.to,f1,'lo')}
      ${tr('Sacks taken',D.off.sacked,D.def.sacked,f1,'lo')}${tr('Possession',D.off.top,D.def.top,t)}</table>
    <div class="ph" style="border-top:1px solid var(--line)"><span>Last ${Math.min(8,D.G)} games</span><span>score · line · O/U</span></div>
    <div class="gms">${dots}</div>
  </div>
  <div class="sr panel">
    <div class="ph" style="margin:0 -16px;padding-top:6px"><span>Players</span><span class="hint">${e(hint||'')}</span></div>
    ${passRows.length?tbl('Passing',['G','Cmp/Att','Cmp%','Yds/G','L3','TD/G','INT/G','High'],passRows,D,'Passing yards by game'):''}
    ${tbl('Receiving',['G','Rec/G','Tgt/G','Yds/G','L3','High','TD','ATD%'],recRows,D,'Receiving yards by game')}
    ${tbl('Rushing',['G','Car/G','YPC','Yds/G','L3','Long','TD','ATD%'],rushRows,D,'Rushing yards by game')}
    <div class="one"><span>Sacks</span>${lead('def','sk',4)||'–'}</div>
    <div class="one"><span>INTs</span>${lead('int','int',3)||'–'}</div>
    <div class="one"><span>Kicking</span>${kick||'–'}</div>
    <div class="note">L3 = last 3 games · ATD% = share of games played with a rushing or receiving TD · game cells: green 10%+ above his average, red 10%+ below</div>
  </div>`;
}

/* ---------- matchup & bets ---------- */
function legRow(l){
  const est=Math.round(l.p*100);
  const val=l.evShow&&l.ev>0?'<span class="val">value</span>':'';
  return `<div class="leg"><div class="lt"><b data-short="${e(l.short||l.label)}">${e(l.label)}</b><span class="px">${l.price!=null?am(l.price):'<i>milestone</i>'}</span></div><div class="lw"><span>${e(l.why)}</span><span class="pe">${est}% est.${val}</span></div></div>`;
}
function renderMatch(id,hint){
  const ev=events.find(x=>x.id===id);
  const sl=data?.slate?.find(x=>x.id===id);
  let awayA,homeA,odds=null;
  if(ev){const {c,a,h}=teams(ev);awayA=a.team.abbreviation;homeA=h.team.abbreviation;odds=C.parseOdds(c.odds?.[0],homeA,awayA)}
  else if(sl){awayA=sl.away;homeA=sl.home}
  if(sl?.odds&&(sl.odds.mlHome!=null||!odds||odds.homeLine==null))odds=sl.odds;
  const TA=data?.teams?.[awayA],TH=data?.teams?.[homeA];
  if(!TA||!TH){el().innerHTML='<div class="none">Season data isn’t available yet for this matchup</div>';return}
  const A=C.season(TA.games),H=C.season(TH.games);
  const lg=C.league(Object.fromEntries(Object.entries(data.teams).map(([k,t])=>[k,C.season(t.games)])));
  const P=sl?.proj||C.project(A,H,lg);
  const SORT=window.__sort||'prob';
  let legs=sl?.top&&!Array.isArray(sl.top)?sl.top[SORT]:null;
  if(!legs){const gm={id,away:awayA,home:homeA,odds,proj:P};legs=C.topLegs(C.gameLegs(gm,A,H,lg),8,SORT)}
  const rk=k=>{const arr=Object.values(data.teams).map(t=>C.season(t.games).def[k]).sort((a,b)=>a-b);return v=>arr.filter(x=>x<v).length+1};
  const passRk=rk('pass'),rushRk=rk('rush'),ydsRk=rk('yds');
  const row=(l,a,b,fmt=f1,better='hi')=>{const ga=better==='hi'?a>b:a<b,gb=better==='hi'?b>a:b<a;return `<tr><td class="${ga?'gd':''}">${fmt(a)}</td><td class="m">${l}</td><td class="${gb?'gd':''}">${fmt(b)}</td></tr>`};
  const txt=(l,a,b)=>`<tr><td>${a}</td><td class="m">${l}</td><td>${b}</td></tr>`;
  const ord=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
  const pc=odds?.homeLine!=null?C.Phi((P.margin+odds.homeLine)/13.5):null, po=odds?.ou!=null?C.Phi((P.total-odds.ou)/10.5):null;
  const favTxt=P.margin>=0?`${homeA} by ${f1(P.margin)}`:`${awayA} by ${f1(-P.margin)}`;
  el().innerHTML=`
  <div class="mx panel">
    <div class="mh"><div class="mt"><img src="${logoOf(awayA)}" alt=""><b>${e(teamName(awayA))}</b><small>${A.W}-${A.L}${A.T?'-'+A.T:''} · away ${A.away.w}-${A.away.l}</small></div>
      <div class="at">at</div>
      <div class="mt"><img src="${logoOf(homeA)}" alt=""><b>${e(teamName(homeA))}</b><small>${H.W}-${H.L}${H.T?'-'+H.T:''} · home ${H.home.w}-${H.home.l}</small></div></div>
    <div class="ob">
      <div><small>Spread</small><b>${odds?.homeLine!=null?`${homeA} ${am(odds.homeLine)}`:'–'}</b></div>
      <div><small>Total</small><b>${odds?.ou!=null?odds.ou:'–'}</b></div>
      <div><small>Moneyline</small><b>${odds?.mlAway!=null?`${awayA} ${am(odds.mlAway)} · ${homeA} ${am(odds.mlHome)}`:'–'}</b></div>
    </div>
    <div class="ph" style="border-top:1px solid var(--line)"><span>Model projection</span></div>
    <div class="pj">
      <div><small>Projected score</small><b>${awayA} ${Math.round(P.away)} – ${homeA} ${Math.round(P.home)}</b></div>
      <div><small>Projected margin</small><b>${favTxt}</b></div>
      <div><small>Win chance</small><b>${awayA} ${pct(1-P.pHome)} · ${homeA} ${pct(P.pHome)}</b></div>
      <div><small>Covers spread</small><b>${pc!=null?`${pc>=0.5?homeA:awayA} ${pct(Math.max(pc,1-pc))}`:'–'}</b></div>
      <div><small>Projected total</small><b>${f1(P.total)}${po!=null?` · ${po>=0.5?'over':'under'} ${pct(Math.max(po,1-po))}`:''}</b></div>
    </div>
    <div class="note" style="padding:10px 18px">Estimates from season stats and the current odds, not guarantees.</div>
  </div>
  <div class="mc panel">
    <div class="ph"><span>${e(awayA)}</span><span>Season per game</span><span>${e(homeA)}</span></div>
    <table class="cmp">
      ${txt('ATS',A.ats.slice(0,A.ats[2]?3:2).join('-'),H.ats.slice(0,H.ats[2]?3:2).join('-'))}
      ${txt('Over-under',A.ou.slice(0,A.ou[2]?3:2).join('-'),H.ou.slice(0,H.ou[2]?3:2).join('-'))}
      ${row('Points scored',A.ppg,H.ppg)}${row('Points allowed',A.papg,H.papg,f1,'lo')}
      ${row('Last 5 scored',A.l5pf,H.l5pf)}${row('Last 5 allowed',A.l5pa,H.l5pa,f1,'lo')}
      ${row('Avg game total',A.tot,H.tot,f1,'none')}
      ${row('Yards',A.off.yds,H.off.yds)}${row('Passing yards',A.off.pass,H.off.pass)}${row('Rushing yards',A.off.rush,H.off.rush)}
      ${txt('Yards allowed',`${f1(A.def.yds)} <i>${ord(ydsRk(A.def.yds))}</i>`,`${f1(H.def.yds)} <i>${ord(ydsRk(H.def.yds))}</i>`)}
      ${txt('Pass yds allowed',`${f1(A.def.pass)} <i>${ord(passRk(A.def.pass))}</i>`,`${f1(H.def.pass)} <i>${ord(passRk(H.def.pass))}</i>`)}
      ${txt('Rush yds allowed',`${f1(A.def.rush)} <i>${ord(rushRk(A.def.rush))}</i>`,`${f1(H.def.rush)} <i>${ord(rushRk(H.def.rush))}</i>`)}
      ${row('3rd down',A.off.third,H.off.third,pct)}${row('Turnovers',A.off.to,H.off.to,f1,'lo')}${row('Takeaways',A.def.to,H.def.to)}${row('Sacks taken',A.off.sacked,H.off.sacked,f1,'lo')}
    </table>
    <div class="note" style="padding:6px 18px">Defense ranks: 1st = fewest allowed</div>
  </div>
  <div class="ml panel">
    <div class="ph"><span>Best bets this game</span><span class="hint">${e(hint||'')}</span></div>
    <div class="legs">${legs.length?legs.map(legRow).join(''):'<div class="none" style="font-size:22px">No lines posted yet</div>'}</div>
    <div class="note" style="padding:8px 16px">Sorted ${({prob:'by probability',ev:'by estimated EV',disagree:'by gap vs market',uncertainty:'by certainty'})[SORT]} (OK to change) · "Milestone" = no sportsbook price · ESPN data</div>
  </div>`;
}

/* ---------- parlays ---------- */
function renderParlays(){
  const d=data?.day;
  if(!d||!d.parlays?.length){el().innerHTML='<div class="none">No suggested parlays right now. They appear once there are upcoming games with odds posted.</div>';return}
  const games=(data.slate||[]).filter(g=>d.games.includes(g.id));
  const book=games.some(g=>g.propsSource==='book');
  const gen=new Date(data.generated).toLocaleString('en-US',{weekday:'short',hour:'numeric',minute:'2-digit'});
  const cards=d.parlays.map(p=>{
    const better=p.evShow&&p.ev>0;
    return `<div class="pcard panel"><div class="pn2">${e(p.name)}<span>${p.legs.length} legs</span></div><div class="pd">${e(p.desc)}</div>
      <div class="legs">${p.legs.map(legRow).join('')}</div>
      <div class="pf"><div><small>Est. chance</small><b>${(p.p*100).toFixed(p.p<0.1?1:0)}%${p.se?`<span style="font-size:16px;color:var(--dim);font-weight:400"> ±${(1.96*p.se*100).toFixed(1)}</span>`:''}</b></div>
        <div><small>Book odds</small><b>${p.price!=null?am(p.price):'–'}</b></div>
        <div><small>Fair odds</small><b>${am(p.fair)}</b></div>
        ${better?'<div class="val big">Book pays more than fair</div>':''}</div></div>`}).join('');
  el().innerHTML=`<div class="pk">
    <div class="ph pkh"><span>Suggested parlays · ${e(d.label==='today'?'today':'next 36 hours')} · ${games.length} games</span><span>${book?'Sportsbook player lines':'Player legs are stat milestones (check your book’s line)'} · updated ${e(gen)}</span></div>
    <div class="pgrid">${cards}</div>
    <div class="note">Estimates blend each team's and player's season with the current odds. Combined chances across different games assume those games are independent; same-game chances come from a joint simulation of the game. Not guarantees; bet what you can afford to lose.</div></div>`;
}

/* ---------- open / close ---------- */
async function show(kind,arg,hint){
  cur={kind,arg,hint};
  document.body.classList.add('season');
  document.body.dataset.screen=kind;
  if(!data)el().innerHTML='<div class="none">Loading stats…</div>';
  await loadData();
  if(!cur||cur.kind!==kind||cur.arg!==arg)return; // changed while loading
  try{
    if(kind==='team'){
      let T=data?.teams?.[arg];
      if(!T||!T.games?.length){el().innerHTML='<div class="none">Building season stats…</div>';T=await localGames(arg).catch(()=>null)}
      if(T)renderTeam(T,hint);else el().innerHTML='<div class="none">Season stats aren’t available right now</div>';
    }
    if(kind==='match')renderMatch(arg,hint);
    if(kind==='parlays')renderParlays();
  }catch(err){console.warn(err);el().innerHTML='<div class="none">Couldn’t build this page</div>'}
  window.fitNames&&fitNames(el());
}
window.Screens={
  show,
  close(){cur=null;document.body.classList.remove('season');delete document.body.dataset.screen},
  isOpen:()=>!!cur,
  current:()=>cur,
  refresh(){if(cur)show(cur.kind,cur.arg,cur.hint)},
  teamName,
  data:()=>data,
  cycleSort(){const o=['prob','ev','disagree','uncertainty'];window.__sort=o[(o.indexOf(window.__sort||'prob')+1)%o.length];if(cur&&cur.kind==='match')show(cur.kind,cur.arg,cur.hint)},
};
// keep the data fresh while a page is up
setInterval(()=>{if(cur)loadData(true).then(()=>cur&&Screens.refresh())},15*60000);
// back-compat names used by the board
window.seasonOpen=()=>!!cur;
window.openSeason=()=>show('team','DET');
window.closeSeason=()=>Screens.close();
loadData();
})();
