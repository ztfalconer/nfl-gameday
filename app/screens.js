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
  if(cur){cur.legs=legs;if(cur.sel!=null)cur.sel=Math.min(cur.sel,legs.length-1)}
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
    <div class="legs">${legs.length?legs.map((l,i)=>legRow(l).replace('<div class="leg"',`<div class="leg${cur&&cur.sel===i?' sel':''}"`)).join(''):'<div class="none" style="font-size:22px">No lines posted yet</div>'}</div>
    <div class="note" style="padding:8px 16px">Sorted ${({prob:'by probability',ev:'by estimated EV',disagree:'by gap vs market',uncertainty:'by certainty'})[SORT]} · ${cur&&cur.sel!=null?'▲▼ choose · OK details · ◀▶ sort':'OK to choose a bet'} · "Milestone" = no sportsbook price · ESPN data</div>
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
    <div class="ph pkh"><span>Suggested parlays · ${e(d.label==='today'?'today':'next 36 hours')} · ${games.length} games</span><span>${book?'Sportsbook player lines':'Player legs are stat milestones (check your book’s line)'} · updated ${e(gen)}${cur&&!cur.fromGame?' · ▼ performance':''}</span></div>
    <div class="pgrid">${cards}</div>
    <div class="note">Estimates blend each team's and player's season with the current odds. Combined chances across different games assume those games are independent; same-game chances come from a joint simulation of the game. Not guarantees; bet what you can afford to lose.</div></div>`;
}

/* ---------- bet tracker: simulated $100-per-bet portfolio, closing-line value, line movement, DraftKings vs FanDuel ---------- */
function renderTracker(){
  const T=data?.tracker;
  if(!T){el().innerHTML='<div class="none">The bet tracker starts once priced forecasts are recorded.</div>';return}
  const money=x=>x==null?'–':(x<0?'−$':'$')+Math.abs(Math.round(x)).toLocaleString();
  const pctS=x=>x==null?'–':(x>0?'+':'')+(x*100).toFixed(1)+'%';
  const cls=x=>x==null?'':x>0?'gd':x<0?'bd':'';
  const M=T.strategies[0];
  const curve=(()=>{const c=M.curve||[];if(c.length<2)return '<div class="tkempty">The profit line appears after two settled game days.</div>';
    const xs=c.map((_,i)=>i),ys=c.map(p=>p.pnl),lo=Math.min(0,...ys),hi=Math.max(0,...ys),W=820,Hh=150,sx=i=>i/(c.length-1)*W,sy=v=>Hh-(v-lo)/(hi-lo||1)*Hh;
    return `<svg viewBox="0 0 ${W} ${Hh}" class="tkc"><line x1="0" x2="${W}" y1="${sy(0)}" y2="${sy(0)}" class="z"/><polyline points="${c.map((p,i)=>sx(i)+','+sy(p.pnl)).join(' ')}" class="${ys[ys.length-1]>=0?'up':'dn'}"/></svg>`})();
  const strat=T.strategies.map(s=>`<tr><td>${e(s.name)}</td><td>${s.bets}${s.open?` <i>${s.open} open</i>`:''}</td><td>${s.w}-${s.l}${s.push?'-'+s.push:''}</td><td class="${cls(s.profit)}">${s.settled?money(s.profit):'–'}</td><td class="${cls(s.roi)}">${pctS(s.roi)}${s.roiLo!=null?` <i>(${pctS(s.roiLo)} to ${pctS(s.roiHi)})</i>`:''}</td><td class="${cls(s.clvAvg)}">${s.clvN?pctS(s.clvAvg)+` <i>n=${s.clvN}</i>`:'–'}</td><td>${s.beatClose!=null?Math.round(s.beatClose*100)+'%':'–'}</td></tr>`).join('');
  const byM=(T.byMarket||[]).slice(0,6).map(s=>`<tr><td>${e(s.name)}</td><td>${s.bets}</td><td>${s.w}-${s.l}</td><td class="${cls(s.profit)}">${s.settled?money(s.profit):'–'}</td><td class="${cls(s.roi)}">${pctS(s.roi)}</td><td class="${cls(s.clvAvg)}">${s.clvN?pctS(s.clvAvg):'–'}</td></tr>`).join('');
  const sp=(q,mkt)=>!q?'–':mkt==='ml'?am(q.price):`${q.point>0&&mkt!=='total'?'+':''}${q.point}${q.price!=null?` <i>${am(q.price)}</i>`:''}`;
  const mv=(T.movement||[]).slice(0,6).map(g=>{const L=k=>g.lines.find(x=>x.mkt===k);const cell=k=>{const x=L(k);if(!x)return '<td>–</td><td>–</td>';
      const moved=x.open&&x.dk&&x.open.point!=null&&x.dk.point!==x.open.point;return `<td>${x.open&&k!=='ml'?`<i>${x.open.point>0&&k==='spread'?'+':''}${x.open.point} →</i> `:''}<b class="${moved?'mvd':''}">${sp(x.dk,k)}</b></td><td>${sp(x.fd,k)}</td>`};
    return `<tr><td>${e(g.label)}</td>${cell('spread')}${cell('total')}${cell('ml')}</tr>`}).join('');
  const pcmp=(T.propCompare?.rows||[]).map(r=>`<tr><td>${e(r.player)} ${e(r.sel)} ${r.point??''} ${e(({player_rush_yds:'rush yds',player_reception_yds:'rec yds',player_receptions:'rec',player_pass_yds:'pass yds',player_anytime_td:'TD'})[r.mkt]||r.mkt)}</td><td class="${Odds.americanToDecimal(r.dk)>=Odds.americanToDecimal(r.fd)?'gd':''}">${am(r.dk)}</td><td class="${Odds.americanToDecimal(r.fd)>Odds.americanToDecimal(r.dk)?'gd':''}">${am(r.fd)}</td></tr>`).join('');
  const rec=(T.recent||[]).slice(0,8).map(b=>`<tr><td>${e(b.label)}</td><td>${b.price!=null?am(b.price):'–'}</td><td class="${b.result==='win'?'gd':b.result==='loss'?'bd':''}">${e(b.result)}${b.actual!=null?` <i>${b.actual}</i>`:''}</td><td class="${cls(b.pnl)}">${money(b.pnl)}</td><td class="${cls(b.clv)}">${b.clv!=null?pctS(b.clv):'–'}</td></tr>`).join('');
  el().innerHTML=`<div class="tkl panel"><div class="ph"><span>Simulated portfolio · $${T.stake} per bet</span><span>${T.counts.pricedBets} bets · ${T.counts.oddsRows.toLocaleString()} quotes</span></div>
    <div class="dbig"><div><small>Profit / loss</small><b class="${cls(M.profit)}">${M.settled?money(M.profit):'$0'}</b></div><div><small>ROI</small><b class="${cls(M.roi)}">${pctS(M.roi)}</b></div><div><small>Record</small><b>${M.w}-${M.l}${M.push?'-'+M.push:''}</b></div><div><small>Avg CLV</small><b class="${cls(M.clvAvg)}">${M.clvN?pctS(M.clvAvg):'–'}<span style="font-size:16px;color:var(--dim);font-weight:400"> ${M.closeN!=null?`${M.closeN} of ${M.closeN+(M.closeMissing||0)} with a real close`:''}</span></b></div></div>
    ${curve}
    <table class="sc"><tr><th>Strategy</th><th>Bets</th><th>W-L-P</th><th>P/L</th><th>ROI (95%)</th><th>CLV</th><th>Beat close</th></tr>${strat}</table>
    ${byM?`<table class="sc"><tr><th>Market</th><th>Bets</th><th>W-L</th><th>P/L</th><th>ROI</th><th>CLV</th></tr>${byM}</table>`:''}
    <div class="note" style="padding:6px 18px 0">Main portfolio = player props still +EV after blending the model 35/65 with the no-vig market (two-sided lines only; long-shot TDs excluded). From 12/20, game lines are no longer counted (the market was more accurate than the model this season) and TD chances use the sportsbook's implied team total; the earlier record is kept as its own row. The other rows are tracked for comparison.</div>
    ${T.diag?`<div class="note" style="padding:8px 18px">Selection check (${T.diag.n} bets with two-sided prices): ${Math.round(T.diag.plusEvRaw*100)}% look +EV on the raw model, ${Math.round(T.diag.plusEvAdj*100)}% after market adjustment. With no real edge, picking the model's preferred side would still make about ${Math.round(T.diag.noEdgeExpected*100)}% look +EV, so +EV counts alone prove nothing; closing-line value and settled ROI are the test.</div>`:''}
  </div>
  <div class="tkr">
    <div class="panel"><div class="ph"><span>Line movement · DraftKings (open → now) vs FanDuel</span><span>home side</span></div>
      ${mv?`<table class="sc tkm"><tr><th>Game</th><th>Spread DK</th><th>FD</th><th>Total DK</th><th>FD</th><th>ML DK</th><th>FD</th></tr>${mv}</table>`:'<div class="tkempty">Movement appears as quotes are archived through the week.</div>'}</div>
    <div class="panel"><div class="ph"><span>Player props · DraftKings vs FanDuel${T.propCompare?.game?' · '+e(T.propCompare.game):''}</span><span>better price highlighted</span></div>
      ${pcmp?`<table class="sc"><tr><th>Line</th><th>DK</th><th>FD</th></tr>${pcmp}</table>`:'<div class="tkempty">Shown once both books post the same line for the next game.</div>'}</div>
    <div class="panel"><div class="ph"><span>Latest graded bets</span><span>result · actual</span></div>
      ${rec?`<table class="sc"><tr><th>Bet</th><th>Price</th><th>Result</th><th>P/L</th><th>CLV</th></tr>${rec}</table>`:'<div class="tkempty">Bets are graded automatically after each game.</div>'}</div>
  </div>`;
}

/* ---------- daily parlays: best 3/5/10-leg anytime-TD and yardage combinations for one game day ---------- */
function renderDaily(){
  const D=data?.daily;
  if(!D||(!D.td?.length&&!D.yds?.length)){el().innerHTML='<div class="none">Daily parlays appear when the next game day\'s matchups are set.</div>';return}
  const day=new Date(D.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
  const pct=p=>p>=0.1?(p*100).toFixed(0)+'%':p>=0.01?(p*100).toFixed(1)+'%':(p*100).toFixed(2)+'%';
  const one=p=>p<0.02?` · 1 in ${Math.round(1/p).toLocaleString()}`:'';
  const card=(set,P)=>{if(!P)return '<div class="dpc panel"><div class="none" style="font-size:20px">Not enough legs today</div></div>';
    const rows=P.legs.map(l=>`<div class="dpr"><span class="dpt">${e(l.team)}</span><b data-short="${e(l.short||l.label)}">${e(l.label)}</b><span class="dpx">${l.price!=null?am(l.price):'–'}</span><span class="dpp">${Math.round(l.p*100)}%</span></div>`).join('');
    return `<div class="dpc panel"><div class="pn2">${P.size}-leg ${set==='td'?'touchdowns':'yards & catches'}<span>${P.games} game${P.games>1?'s':''}${P.sameGame?' · same-game legs':''}</span></div>
      <div class="dprs">${rows}</div>
      <div class="pf"><div><small>Est. chance</small><b>${pct(P.p)}<span style="font-size:16px;color:var(--dim);font-weight:400"> ±${(1.96*P.se*100).toFixed(P.p<0.01?2:1)}${one(P.p)}</span></b></div>
        <div><small>Fair odds</small><b>${P.fair!=null?am(P.fair):'–'}</b></div>
        <div><small>Book odds</small><b>${P.price!=null?am(P.price):'–'}</b></div>
        ${P.priceNote?`<div class="dpn">${e(P.priceNote)}</div>`:''}</div></div>`};
  const by=(set,k)=>(D[set]||[]).find(x=>x.size===k);
  el().innerHTML=`<div class="pk">
    <div class="ph pkh"><span>Daily parlays · ${e(day)} · ${D.games.length} game${D.games.length>1?'s':''}</span><span>Highest estimated chance · ${(D.sims||0).toLocaleString()} simulations per game</span></div>
    <div class="dpg">${['td','yds'].map(set=>[3,5,10].map(k=>card(set,by(set,k))).join('')).join('')}</div>
    <div class="note">Legs are chosen to give the highest combined chance, one leg per player. Legs from the same game come from a joint simulation of that game (a QB and his receivers rise and fall together); different games are treated as independent. Model estimates, not validated edges; long combinations below 10% have hit more often than simulated. Bet what you can afford to lose.</div></div>`;
}

/* ---------- bet detail: why this projection + scenario stress test ---------- */
const pc=x=>x==null?'–':Math.round(x*100)+'%';
const fmtV=(x,stat)=>x==null?'–':(stat==='rec.rec'?(Math.round(x*10)/10).toFixed(1):Math.round(x));
function renderDetail(leg){
  const st=leg.rule?.stat, under=leg.rule?.kind==='under';
  // saved details hold the chance of going over the line; an under bet needs the other side
  const flip=x=>x==null?x:1-x, neg=x=>x==null?x:-x;
  const D=leg.detail&&under?{...leg.detail,base:{...leg.detail.base,p:flip(leg.detail.base.p)},sensWorkload:neg(leg.detail.sensWorkload),sensScript:neg(leg.detail.sensScript),
    scen:leg.detail.scen.map(x=>({...x,name:x.name.replace(/^Line (\S+)\+$/,'Under $1'),p:flip(x.p),dp:neg(x.dp)}))}:leg.detail;
  const head=`<div class="ph"><span>${e(leg.label)}</span><span>${leg.price!=null?'Price '+am(leg.price):'Milestone · no price'} · ${e((leg.v||'v1').toUpperCase())}</span></div>`;
  if(!D){el().innerHTML=`<div class="dl panel">${head}<div class="dbig"><div><small>Estimated chance</small><b>${pc(leg.p)}</b></div></div><div class="note" style="padding:14px 18px">${e(leg.why||'')}</div><div class="note" style="padding:0 18px">Detailed projections and scenarios are available for yardage and reception milestones from Model V2.</div></div><div class="dr panel"></div>`;return}
  const b=D.base, lo=b.p10, hi=b.p90, span=Math.max(1,hi-lo);
  const pos=x=>Math.max(0,Math.min(100,(x-lo)/span*100));
  const h=leg.hist||{};
  const why=D.why.length?D.why.map(w=>`<div class="wy"><span class="${w.delta>0?'gd':w.delta<0?'bd':''}">${w.delta?((w.delta>0?'+':'')+fmtV(w.delta,st)):'·'}</span>${e(w.text)}</div>`).join(''):'<div class="note">No single factor stands out.</div>';
  const rows=D.scen.map(x=>{const w=Math.min(50,Math.abs(x.dp)*100);return `<tr class="${x.name===D.mostInfluential?'mi':''}"><td>${e(x.name)}</td><td>${fmtV(x.mean,st)}</td><td>${pc(x.p)}</td><td class="${x.dp>0.005?'gd':x.dp<-0.005?'bd':''}">${(x.dp>0?'+':'')+(x.dp*100).toFixed(0)}</td><td class="bar"><i style="${x.dp>=0?'left:50%':'right:50%'};width:${w}%" class="${x.dp>=0?'up':'dn'}"></i></td></tr>`}).join('');
  el().innerHTML=`
  <div class="dl panel">${head}
    <div class="dbig"><div><small>Chance ${under?'under '+e(String(leg.rule.line)):leg.rule.kind==='over'?'over '+e(String(leg.rule.line)):'of '+e(String(leg.rule.line))+'+'}</small><b>${pc(b.p)}</b></div><div><small>Projection (mean)</small><b>${fmtV(b.mean,st)}</b></div><div><small>Median</small><b>${fmtV(b.median,st)}</b></div></div>
    <div class="rng"><small>Likely range (10th–90th percentile)</small><div class="rb"><div class="iq" style="left:${pos(b.p25)}%;width:${pos(b.p75)-pos(b.p25)}%"></div><div class="ln" style="left:${pos(leg.rule.line)}%"></div><div class="md" style="left:${pos(b.median)}%"></div></div>
      <div class="rl"><span>${fmtV(lo,st)}</span><span>line ${e(String(leg.rule.line))}</span><span>${fmtV(hi,st)}</span></div></div>
    <table class="sc dh"><tr><th>History</th><th></th></tr>
      <tr><td>This season</td><td>${h.n?`${h.hit} of ${h.n} games (${pc(h.hit/h.n)})`:'–'}</td></tr>
      <tr><td>Last ${h.n5||5}</td><td>${h.n5?`${h.hit5} of ${h.n5}`:'–'}</td></tr>
      <tr><td>Sample size</td><td>${leg.n||'–'} games</td></tr>
      <tr><td>Uncertainty (sd)</td><td>${fmtV(b.sd,st)}</td></tr>
      ${leg.quality?`<tr><td>Flags</td><td class="bd">${e(leg.quality.join(', '))}</td></tr>`:''}</table>
    <div class="ph" style="border-top:1px solid var(--line)"><span>Why this projection?</span><span>change to the projection</span></div>
    <div class="why">${why}</div>
  </div>
  <div class="dr panel">
    <div class="ph"><span>Scenario stress test</span><span>hypothetical · Back to return</span></div>
    <table class="sc"><tr><th>Scenario</th><th>Proj.</th><th>Chance</th><th>Pts</th><th></th></tr>
      <tr class="bs"><td>Baseline</td><td>${fmtV(b.mean,st)}</td><td>${pc(b.p)}</td><td>–</td><td></td></tr>${rows}</table>
    <div class="dsum"><div><small>Most influential</small><b>${e(D.mostInfluential||'–')}</b></div>
      <div><small>Workload sensitivity</small><b>${D.sensWorkload!=null?(D.sensWorkload*100).toFixed(1)+' pts per 1%':'–'}</b></div>
      <div><small>Game-script swing</small><b>${D.sensScript!=null?(D.sensScript>0?'+':'')+(D.sensScript*100).toFixed(0)+' pts':'–'}</b></div></div>
    <div class="note" style="padding:6px 18px">${e(D.scriptNote)} Workload and pace rows rerun the model with that change. No injuries or lineup changes are assumed.</div>
  </div>`;
}

/* ---------- live tracker: pregame forecast vs. current game ---------- */
function liveNow(ev){
  const st=ev?.status||ev?.competitions?.[0]?.status||{}, per=st.period||0, m=/(\d+):(\d+)/.exec(st.displayClock||'');const clk=m?(+m[1])+(+m[2])/60:0;
  const S=typeof state==='function'?state(ev):st.type?.state;
  if(S!=='in')return S==='post'?0:1;
  if(/half/i.test(st.type?.shortDetail||st.type?.detail||''))return 0.5;
  if(per>4)return Math.max(0,clk/60);
  return Math.max(0,Math.min(1,(60-((per-1)*15+(15-clk)))/60));
}
function curStat(pid,stat){
  const ps=(typeof summary!=='undefined'&&summary)?summary.boxscore?.players||[]:[];
  const map={'rush.yds':['rushing','YDS'],'rec.yds':['receiving','YDS'],'rec.rec':['receiving','REC'],'pass.yds':['passing','YDS']};
  let found=false,total=0;
  for(const t of ps)for(const c of t.statistics||[]){const a=(c.athletes||[]).find(x=>x.athlete?.id===pid);if(!a)continue;found=true;
    if(stat==='td'){if(c.name==='rushing'||c.name==='receiving')total+=+(a.stats[c.labels.indexOf('TD')])||0}
    else if(map[stat]&&c.name===map[stat][0])total=+(a.stats[c.labels.indexOf(map[stat][1])])||0}
  return found?total:0;
}
function renderLive(id){
  const ev=events.find(x=>x.id===id); const pre=data?.pregame?.[id]||data?.slate?.find(x=>x.id===id)?.legs;
  const legs=(pre||[]).filter(l=>l.v==='v2'&&(l.type==='PLY'||l.type==='TD')&&l.pid&&l.rule).sort((x,y)=>y.p-x.p).slice(0,10);
  if(!legs.length){el().innerHTML='<div class="none">No pregame V2 forecasts saved for this game</div>';return}
  const rem=liveNow(ev), {a,h}=teams(ev), upd=typeof lastSummaryAt!=='undefined'?lastSummaryAt:0, stale=Date.now()-upd>90000;
  const rows=legs.map(l=>{
    const x=curStat(l.pid,l.rule.stat), t=l.rule.line, b=l.detail?.base;
    let pNow,proj;
    if(l.type==='TD'){const lam=-Math.log(Math.max(1e-6,1-l.p));pNow=x>=1?1:1-Math.exp(-lam*rem);proj=x}
    else if(b){
      const done=b.mean*(1-rem), k=Math.max(1,b.mean*0.15), r=(x+k)/(done+k), w=(1-rem)*0.6;
      const teamMargin=(l.team===h.team.abbreviation?1:-1)*((+h.score||0)-(+a.score||0));
      const sc=l.detail.scen||[], pick=nm=>sc.find(z=>z.name===nm);
      const s=teamMargin>=14?pick(`${l.team} wins by 14+`):teamMargin>=7?pick(`${l.team} wins by 7+`):teamMargin<=-14?pick(`${l.team} loses by 14+`):teamMargin<=-7?pick(`${l.team} loses by 7+`):null;
      const script=s&&b.mean>0?s.mean/b.mean:1;
      const remMean=b.mean*rem*Math.pow(r,w)*script, remSd=Math.max(1,b.sd*Math.sqrt(rem));
      proj=x+remMean;
      if(l.rule.kind==='under')pNow=x>=t?0:rem<=0?1:C.Phi((Math.ceil(t)-0.5-x-remMean)/remSd);
      else{const need=l.rule.kind==='over'?Math.floor(t)+1:t; pNow=x>=need?1:rem<=0?0:1-C.Phi((need-0.5-x-remMean)/remSd)}
    }else return '';
    const d=pNow-l.p;
    return `<tr><td>${e(l.label)}</td><td>${pc(l.p)}</td><td>${fmtV(x,l.rule.stat)}</td><td>${l.type==='TD'?'–':fmtV(proj,l.rule.stat)}</td><td><b>${pc(pNow)}</b></td><td class="${d>0.005?'gd':d<-0.005?'bd':''}">${(d>0?'+':'')+(d*100).toFixed(0)}</td></tr>`}).join('');
  el().innerHTML=`<div class="lv2 panel"><div class="ph"><span>Live tracker · ${e(a.team.abbreviation)} ${e(a.score)} – ${e(h.team.abbreviation)} ${e(h.score)} · ${e(ev.status.type.shortDetail)}</span><span class="${stale?'bd':''}">${stale?'STALE · ':''}updated ${upd?new Date(upd).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'}):'–'} · ${e(cur?.hint||'')}</span></div>
    <table class="sc lt2"><tr><th>Pregame forecast</th><th>Pregame</th><th>Now</th><th>Proj. final</th><th>Updated</th><th>Pts</th></tr>${rows}</table>
    <div class="note" style="padding:8px 18px">Updated chances blend the pregame projection for the time left with the workload seen so far and the current score (game-script effects from the simulation). Live estimate, not validated. ESPN data can lag the broadcast.</div></div>`;
}

/* ---------- model performance + methodology ---------- */
const f3=x=>x==null?'–':x.toFixed(3), f1n=x=>x==null?'–':x.toFixed(1);
function renderPerf(){
  const P=data?.perf; if(!P){el().innerHTML='<div class="none">Performance data not available yet</div>';return}
  const L=P.ledger, B=P.backtest;
  const lrows=(L?.rows||[]).map(r=>`<tr><td>${e(r.market)}</td><td>${e(r.model.toUpperCase())}</td><td class="b">${r.n}</td><td>${pc(r.hitRate)}${r.hitCI?` <i>(${pc(r.hitCI[0])}–${pc(r.hitCI[1])})</i>`:''}</td><td>${pc(r.avgPredicted)}</td><td>${f3(r.brier)}</td><td>${f1n(r.mae)}</td><td>${r.priced?`${r.priced} · ${(r.roi*100).toFixed(1)}%`:'–'}</td></tr>`).join('');
  const cell=x=>x?(x.brier!=null?f3(x.brier):f1n(x.mae)):'–';
  const brows=(B?.rows||[]).map(r=>{const vals=['baseline','v1','v2','sim','market'].map(m=>r[m]?(r[m].brier??r[m].mae):null);const best=Math.min(...vals.filter(v=>v!=null));
    return `<tr><td>${e(r.label)}</td>${['baseline','v1','v2','sim','market'].map((m,i)=>`<td class="${vals[i]!=null&&vals[i]===best?'gd':''}">${cell(r[m])}${r[m]?`<i> ${r[m].n}</i>`:''}</td>`).join('')}</tr>`}).join('');
  el().innerHTML=`<div class="pf2 panel"><div class="ph"><span>Model performance · live forecasts</span><span>${L?`${L.settled} settled of ${L.forecasts} recorded`:'no ledger yet'} · ▼ methodology</span></div>
    ${lrows?`<table class="sc"><tr><th>Market</th><th>Model</th><th>n</th><th>Hit rate (95%)</th><th>Avg forecast</th><th>Brier</th><th>MAE</th><th>Priced · ROI*</th></tr>${lrows}</table>`:'<div class="none" style="height:140px;font-size:24px">Forecasts settle after games finish; results appear here.</div>'}
    <div class="note" style="padding:4px 18px">*ROI = 1 unit on every forecast that had a real recorded price (a description of the model, not bets placed). Closing-line value: ${e(L?.clv||'not available')}. Small samples are noisy; check n.</div>
    <div class="ph" style="border-top:1px solid var(--line)"><span>Backtest · untouched ${B?B.holdoutFrom+'–'+Math.max(...B.seasons):''} seasons</span><span>Brier for chances, average miss for points · lower is better · small number = sample size</span></div>
    ${brows?`<table class="sc"><tr><th>Market</th><th>Season avg</th><th>V1</th><th>V2</th><th>Simulation</th><th>Market</th></tr>${brows}</table>`:'<div class="none">Backtest not available</div>'}
  </div>`;
}
function renderMethod(){
  const P=data?.perf||{}, act=P.active||{};
  const live=Object.entries(act).map(([k,v])=>`${k} ${v.toUpperCase()}`).join(' · ');
  el().innerHTML=`<div class="mt2 panel"><div class="ph"><span>Methodology</span><span>${P.espnOnly===false?'ESPN + The Odds API':'ESPN data only'} · ▼ back to parlays</span></div><div class="mcol">
    <div><h3>Data</h3><p>ESPN box scores, scores, schedules, injury designations and the DraftKings lines ESPN shows. 2021–present history, refreshed every 6 hours. ${P.espnOnly===false?'Player-prop lines and prices (DraftKings, then FanDuel) from The Odds API, fetched once per game within 24 hours of kickoff.':'No other data provider is used.'}</p>
    <h3>Team model (V2)</h3><p>Weighted ridge regression of points, plays and pass share on offense and defense team effects, home field (estimated from data) and recency weights across seasons. Pass share responds to the expected score.</p>
    <h3>Player model (V2)</h3><p>Projected team attempts × the player's recency-weighted share × his efficiency (shrunk toward league average) × the opponent's allowed efficiency. Counts follow negative-binomial and binomial distributions; yards add up per opportunity. Players appear only in games they actually played.</p></div>
    <div><h3>Simulation</h3><p>25,000 simulated games per matchup share one game script resampled from real games, so related outcomes move together. Same-game chances = share of simulated games where every leg hits.</p>
    <h3>Betting math</h3><p>Real prices only. Vig removed only when both sides are posted. EV = win × (decimal − 1) − loss, with pushes. Value tags appear only for markets that beat the no-vig market in the backtest${(P.validated||[]).length?': '+e(P.validated.join(', ')):' (none currently)'}.</p>
    <h3>Validation</h3><p>Week-by-week backtest using only earlier games; settings tuned on earlier seasons, scored on untouched recent seasons. V2 is used only where it beat V1 on both. Live: ${e(live||'–')}.</p>
    <h3>Limits</h3><p>No injuries beyond ESPN designations, no weather, no snap counts or routes. Historical player positions and red-zone touches aren't available. Estimates, not guarantees.</p></div></div></div>`;
}

/* ---------- open / close ---------- */
async function show(kind,arg,hint){
  cur=(cur&&cur.kind===kind&&cur.arg===arg)?{...cur,hint}:{kind,arg,hint};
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
    if(kind==='detail')renderDetail(arg);
    if(kind==='live')renderLive(arg);
    if(kind==='perf')renderPerf();
    if(kind==='daily')renderDaily();
    if(kind==='tracker')renderTracker();
    if(kind==='method')renderMethod();
  }catch(err){console.warn(err);el().innerHTML='<div class="none">Couldn’t build this page</div>'}
  window.fitNames&&fitNames(el());
}
window.Screens={
  pickLeg(i){if(cur?.kind!=='match'||!cur.legs?.[i])return;const back={...cur,sel:i};show('detail',cur.legs[i],'');cur.back=back},
  data:()=>data,
  show,
  close(){cur=null;document.body.classList.remove('season');delete document.body.dataset.screen},
  isOpen:()=>!!cur,
  current:()=>cur,
  refresh(){if(cur)show(cur.kind,cur.arg,cur.hint)},
  teamName,
  data:()=>data,
  key(k){
    if(!cur)return false;
    if(cur.kind==='match'){
      if(k==='Enter'||k===' '){if(cur.sel==null){cur.sel=0;show('match',cur.arg,cur.hint)}else{const l=cur.legs?.[cur.sel];if(l){const back={...cur};show('detail',l,'');cur.back=back}}return true}
      if(cur.sel!=null&&(k==='ArrowDown'||k==='ArrowUp')){cur.sel=Math.max(0,Math.min((cur.legs?.length||1)-1,cur.sel+(k==='ArrowDown'?1:-1)));show('match',cur.arg,cur.hint);return true}
      if(cur.sel!=null&&(k==='ArrowLeft'||k==='ArrowRight')){this.cycleSort();return true}
      return false;
    }
    if(cur.kind==='detail')return k==='Enter'||k===' '||k==='ArrowDown'||k==='ArrowUp';
    if(!cur.fromGame&&['parlays','perf','method'].includes(cur.kind)&&(k==='ArrowDown'||k==='ArrowUp')){const o=['parlays','perf','method'];show(o[(o.indexOf(cur.kind)+(k==='ArrowDown'?1:2))%3]);return true}
    return false;
  },
  back(){
    if(!cur)return false;
    if(cur.kind==='match'&&cur.sel!=null){cur.sel=null;show('match',cur.arg,cur.hint);return true}
    if(cur.kind==='detail'&&cur.back){const b=cur.back;cur={...b};show(b.kind,b.arg,b.hint);return true}
    if(cur.kind==='perf'||cur.kind==='method'){const fg=cur.fromGame;show('parlays');cur.fromGame=fg;return true}
    return false;
  },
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
