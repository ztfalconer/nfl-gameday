/* Home menu: the app opens here, and Back always has somewhere to land.
   Levels: menu (big tiles) -> teams (pick a team) / games (pick a matchup). */
(function(){
const $=id=>document.getElementById(id);
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let level='menu', foc={menu:0,teams:0,games:0}, exitArmed=0;
let returnTo=null; // where Back goes from a page opened here

const TEAMS=['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX','KC','LAC','LAR','LV','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WSH'];
const logo=a=>`https://a.espncdn.com/i/teamlogos/nfl/500/${a.toLowerCase()}.png`;
const COLS={menu:4,teams:8,games:4};

function tiles(){
  const live=events.filter(x=>state(x)==='in'), fin=events.filter(x=>state(x)==='post'), up=events.filter(x=>state(x)==='pre');
  const det=events.find(x=>teams(x).c.competitors.some(t=>t.team.abbreviation==='DET'));
  const mini=evs=>evs.slice(0,3).map(ev=>{const {a,h}=teams(ev);return `<div class="mini"><span>${e(a.team.abbreviation)} ${state(ev)==='pre'?'':e(a.score)}</span><span>${e(h.team.abbreviation)} ${state(ev)==='pre'?'':e(h.score)}</span><small>${state(ev)==='pre'?gTime(ev):e(ev.status.type.shortDetail)}</small></div>`}).join('');
  const D=window.Screens&&Screens.data?Screens.data():null;
  const pl=D?.day?.parlays||[];
  const lions=D?.teams?.DET?.games||[], W=lions.filter(g=>g.pf>g.pa).length, L=lions.filter(g=>g.pf<g.pa).length;
  const nextUp=up[0];
  return [
    {id:'board',t:'Live board',s:`${live.length} live · ${fin.length} final · ${up.length} upcoming`,body:`<div class="minis">${mini(live.length?live:(up.length?up:fin))}</div>`},
    {id:'parlays',t:'Parlays',s:'Players, teams and same game',body:pl.length?`<div class="big">${pl.length}</div><div class="sm">${e(pl[0].name)} · ${Math.round(pl[0].p*100)}% est.</div>`:'<div class="sm">Appear when odds are posted</div>'},
    {id:'daily',t:'Daily parlays',s:D?.daily?.td?.length?`Best 3, 5 & 10 legs · ${D.daily.games.length} game${D.daily.games.length>1?'s':''}`:'TDs & yards, 3/5/10 legs',body:D?.daily?.td?.[0]?`<div class="big">${Math.round(D.daily.td[0].p*100)}%</div><div class="sm">3-leg TD parlay est.</div>`:'<div class="sm">Best combos for the day</div>'},
    {id:'tracker',t:'Bet tracker',s:D?.tracker?`${D.tracker.counts.pricedBets} bets tracked · $100 each`:'Simulated $100 bets',body:D?.tracker?.strategies?.[0]?.settled?`<div class="big ${D.tracker.strategies[0].profit>=0?'gd':'bd'}">${D.tracker.strategies[0].roi!=null?(D.tracker.strategies[0].roi>0?'+':'')+(D.tracker.strategies[0].roi*100).toFixed(1)+'%':'–'}</div><div class="sm">ROI · ${D.tracker.strategies[0].w}-${D.tracker.strategies[0].l}</div>`:'<div class="sm">ROI, closing-line value, DraftKings vs FanDuel</div>'},
    {id:'lions',t:'Lions season',s:'Averages & trends',body:`<img src="${logo('DET')}" alt=""><div class="big">${lions.length?W+'-'+L:''}</div>${det?`<div class="sm">${state(det)==='pre'?'Next game: '+gTime(det):e(teams(det).a.team.abbreviation+' '+teams(det).a.score+' – '+teams(det).h.team.abbreviation+' '+teams(det).h.score)}</div>`:''}`},
    {id:'teams',t:'All teams',s:'Any team’s season',body:`<div class="lgrid">${['KC','BUF','PHI','SF','GB','BAL'].map(a=>`<img src="${logo(a)}" alt="">`).join('')}</div>`},
    {id:'props',t:'Odds & props',s:'DraftKings vs FanDuel, player props',body:'<div class="vs"><img src="logos/dk.png" alt="DraftKings" style="height:64px;width:auto"><span></span><img src="logos/fd.png" alt="FanDuel" style="height:64px;width:auto"></div>'},
    {id:'games',t:'Suggested bets',s:'Which bet, which book, game by game',body:nextUp?(()=>{const {a,h}=teams(nextUp);return `<div class="vs"><img src="${logo(a.team.abbreviation)}" alt=""><span>@</span><img src="${logo(h.team.abbreviation)}" alt=""></div><div class="sm">${gTime(nextUp)}</div>`})():'<div class="sm">This week’s games</div>'},
  ];
}

function render(){
  const el=$('home'); if(!el)return;
  const D=window.Screens&&Screens.data?Screens.data():null;
  let body='',title='';
  if(level==='menu'){
    const T=tiles(); foc.menu=Math.min(foc.menu,T.length-1);
    body=`<div class="hm-tiles">${T.map((x,i)=>`<div class="ht ${i===foc.menu?'foc':''}"><div class="hb">${x.body}</div><div class="htt">${e(x.t)}</div><div class="hts">${e(x.s)}</div></div>`).join('')}</div>`;
  }else if(level==='teams'){
    title='Pick a team';
    body=`<div class="hm-teams">${TEAMS.map((a,i)=>{const g=D?.teams?.[a]?.games||[];const W=g.filter(x=>x.pf>x.pa).length,L=g.filter(x=>x.pf<x.pa).length;
      return `<div class="tt ${i===foc.teams?'foc':''}"><img src="${D?.teams?.[a]?.logo||logo(a)}" alt=""><b>${a}</b><small>${g.length?W+'-'+L:''}</small></div>`}).join('')}</div>`;
  }else{
    title='Pick a matchup';
    const evs=gamesList();
    body=evs.length?`<div class="hm-games">${evs.map((ev,i)=>{const {a,h}=teams(ev),s=state(ev);
      return `<div class="gt ${i===foc.games?'foc':''}"><div class="gr"><img src="${logo(a.team.abbreviation)}" alt=""><b>${e(a.team.abbreviation)}</b><span>${s==='pre'?'':e(a.score)}</span></div><div class="gr"><img src="${logo(h.team.abbreviation)}" alt=""><b>${e(h.team.abbreviation)}</b><span>${s==='pre'?'':e(h.score)}</span></div><small class="${s==='in'?'lv':''}">${s==='pre'?gTime(ev)+' · '+e(teams(ev).c.broadcasts?.[0]?.names?.[0]||''):e(ev.status.type.shortDetail)}</small></div>`}).join('')}</div>`:'<div class="none">No games on the schedule</div>';
  }
  el.innerHTML=`<div class="hm-head"><img class="hm-logo" src="falcons-nest.png" alt="The Falcons Nest Sportsbook">${title?`<div class="hm-title">${title}</div>`:''}</div>${body}
    <div class="hm-foot">${level==='menu'?'◀ ▶ choose · OK open · Back to choose a sport':'Arrows choose · OK open · Back to the menu'}${exitArmed>Date.now()?'<span class="exit">Press Back again to exit</span>':''}</div>`;
}
function gamesList(){ // upcoming first, then live, then finished
  const o={pre:0,in:1,post:2};
  return events.slice().sort((x,y)=>o[state(x)]-o[state(y)]||new Date(x.date)-new Date(y.date));
}
function count(){return level==='menu'?8:level==='teams'?TEAMS.length:gamesList().length}

function open(){document.body.classList.add('home');render()}
function close(){document.body.classList.remove('home')}
function isOpen(){return document.body.classList.contains('home')}

function choose(){
  if(level==='menu'){
    const id=['board','parlays','daily','tracker','lions','teams','props','games'][foc.menu];
    if(id==='props'){const g=events.filter(x=>state(x)==='pre').sort((x,y)=>new Date(x.date)-new Date(y.date))[0];location.href='preview.html?sport=nfl'+(g?'&event='+g.id:'');return}
    if(id==='parlays'||id==='daily'){location.href='parlays.html?from=nfl'+(id==='daily'?'&tab=3':'');return}
    if(id==='games'){location.href='bets.html';return}
    if(id==='teams'){level=id;render();return}
    close();
    if(id==='board'){returnTo=null;Screens.close();view=0;applyView();renderStrip();return}
    returnTo='menu';
    if(id==='parlays')Screens.show('parlays');
    if(id==='daily')Screens.show('daily');
    if(id==='tracker')Screens.show('tracker');
    if(id==='lions')Screens.show('team','DET','Back to the menu');
    renderStrip();return;
  }
  close();returnTo=level;
  if(level==='teams')Screens.show('team',TEAMS[foc.teams],'Back to teams');
  if(level==='games'){const ev=gamesList()[foc.games];if(ev){pinned=true;feature(ev.id);view=viewList().indexOf('match');applyView();Screens.current()&&(Screens.current().fromHome=true)}}
  renderStrip();
}
function key(k){
  const n=count(), cols=COLS[level];
  let f=foc[level];
  if(k==='ArrowRight')f=Math.min(n-1,f+1);
  else if(k==='ArrowLeft')f=Math.max(0,f-1);
  else if(k==='ArrowDown')f=Math.min(n-1,f+cols);
  else if(k==='ArrowUp')f=Math.max(0,f-cols);
  else if(k==='Enter'||k===' '){choose();return true}
  else if(k==='Escape'||k==='Backspace'){return back()}
  else return false;
  foc[level]=f;render();return true;
}
function back(){ // true = handled; false = let the app close
  if(level!=='menu'){level='menu';render();return true}
  location.href='start.html';return true; // back to the sport picker
}
// Back from a page or the board lands here
function backFromApp(){
  if(returnTo&&Screens.isOpen()){const r=returnTo;returnTo=null;Screens.close();level=r;open();return true}
  returnTo=null;Screens.close();level='menu';open();return true;
}
function pick(i){if(i>=0&&i<count()){foc[level]=i;choose()}}
window.Home={pick,open,close,isOpen,key,back,backFromApp,render,clearReturn:()=>{returnTo=null},hasReturn:()=>!!returnTo};
setInterval(()=>{if(isOpen())render()},30000);
})();
