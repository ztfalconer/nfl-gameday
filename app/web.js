/* ESPN's dark-background set turns some teams plain white; these keep their colors because the normal logo reads fine on black */
window.teamLogo=u=>String(u).replace(/\/(ncaa|nba)\/500-dark\/(\w+)\.png/,(m,l,t)=>(l==='nba'?['tor']:['333','2049','252','2084','228','150','2258','84','153','249','205','2534','218','2633','251','254','2363','357']).includes(t)?`/${l}/500/${t}.png`:m);
/* special NBA and NHL games, from ESPN's name for them. The dated logos stop after this season. Logos courtesy of SportsLogos.Net */
window.eventLogo=(lg,note,now=Date.now())=>{const n=String(note||''),y=now<Date.UTC(2027,7,1),k=lg==='nba'&&/NBA Finals/i.test(n)?'nba-finals':!y?'':lg==='nhl'&&/Winter Classic/i.test(n)?'winter-classic':lg==='nhl'&&/Stadium Series/i.test(n)?'stadium-series':/All-?Star/i.test(n)&&(lg==='nba'||lg==='nhl')?lg+'-all-star':'';return k?`logos/events/${k}.png`:null};
/* the logo at the top right of a scores page: the bowl, tournament or playoffs the game belongs to, else null for the league's own */
window.gameLogo=(lg,ev)=>{const n=(ev?.competitions?.[0]?.notes||[]).map(x=>x.headline||'').join(' · '),po=ev?.season?.type===3,y=ev?.season?.year;
  if(lg==='cfb'){const b=window.CFP&&CFP.bowlLogo(n);return b?[b,n]:/playoff|cfp/i.test(n)?/national championship/i.test(n)?['logos/cfp-final.png','CFP National Championship']:['logos/cfp.png','College Football Playoff']:null}
  if(lg==='cbb')return /NCAA.*(Championship|Tournament)|March Madness/i.test(n)&&!/women|NIT\b/i.test(n)?y===2027&&/Final Four|National (Championship|Semifinal)/i.test(n)?['logos/ff.png','Final Four']:['logos/mm.png','March Madness']:null;
  if(lg==='nfl')return !po||/pro bowl/i.test(n)?null:/super bowl/i.test(n)&&y===2026?['logos/sb-2026.png','Super Bowl LXI']:/\b(AFC|NFC) Championship/i.test(n)?[`logos/events/${/\bAFC/i.test(n)?'afc':'nfc'}.png`,n]:['logos/events/nfl-playoffs.png','NFL Playoffs'];
  const e=eventLogo(lg,n);return e?[e,n]:po?[`logos/${lg}-playoffs.png`,lg.toUpperCase()+' Playoffs']:null};
/* league = [src, alt], or null on a tournament's own page, where the clock's spot already has the tournament logo */
window.topLogo=(lg,ev,league)=>{const el=document.getElementById('lglogo');if(!el)return;const g=gameLogo(lg,ev),same=!league&&g&&!/bowls\//.test(g[0]),L=same?null:g||league;
  el.hidden=!L;if(L&&el.getAttribute('src')!==L[0]){el.src=L[0];el.alt=L[1]}el.className=g?'ev':''};
/* Browser (PC / phone) controls. Inactive inside the Fire TV app, which loads pages from file://.
   Taps and clicks drive the same controls as the remote, so every screen behaves the same way. */
(function(){
if(!/^https?:$/.test(location.protocol))return;
const H=document.documentElement; H.classList.add('web');
const key=k=>dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
const page=/(mm|cfp|preview|playoffs|best|bets|parlays|mybets|tour)\.html/.test(location.pathname)?'mm':/(c[bf]b|pro)\.html/.test(location.pathname)?'cbb':/start\.html|\/app\/?$/.test(location.pathname)?'start':'nfl';
const idx=el=>[...el.parentElement.children].indexOf(el);

/* toolbar: Back · ▲ · ▼ · Home (sits in the empty middle of the header) */
const css=document.createElement('style');
css.textContent=`html.web .upd,html.web #upd.upd{visibility:hidden}
#webbar{position:absolute;top:20px;left:${/mybets/.test(location.pathname)?720:page==='mm'?1430:page==='start'?1480:page==='cbb'?820:600}px;display:flex;gap:10px;z-index:50}
#webbar button{font-family:inherit;font-size:20px;font-weight:700;line-height:1;color:#e9eef6;background:#111826;border:1px solid #1d2636;border-radius:10px;padding:9px 13px;cursor:pointer;letter-spacing:1px}
#webbar button:hover{border-color:#ffc93c;color:#ffc93c}
html.web .ch,html.web .ht,html.web .tt,html.web .gt,html.web .t,html.web .leg{cursor:pointer}
#webrot{display:none;position:fixed;left:0;right:0;bottom:0;padding:14px;text-align:center;font:600 15px sans-serif;color:#8794a8;background:#05070c}
@media (orientation:portrait) and (max-width:900px){#webrot{display:block}}`;
document.head.appendChild(css);
addEventListener('DOMContentLoaded',()=>{
  const st=document.getElementById('stage')||document.body;
  const bar=document.createElement('div');bar.id='webbar';
  const B=(t,f,title)=>{const b=document.createElement('button');b.textContent=t;b.title=title;b.onclick=e=>{e.stopPropagation();f()};bar.appendChild(b)};
  if(page!=='start'){
    B('◀ Back',()=>key('Escape'),'Back (Esc)');
    if(page==='nfl')B('▲',()=>key('ArrowUp'),'Previous view (↑)');
    if(page!=='mm')B('▼',()=>key('ArrowDown'),'Next view (↓)');
    if(page==='nfl')B('☰ Menu',()=>window.toggleSeason&&toggleSeason(),'Menu');
    B('Sports',()=>{location.href='start.html'},'Pick a sport');
  }
  st.appendChild(bar);
  const rot=document.createElement('div');rot.id='webrot';rot.textContent='Turn your phone sideways for the full board · pinch to zoom';document.body.appendChild(rot);
});

/* direct taps */
document.addEventListener('click',e=>{
  const t=e.target.closest('.ch,.ht,.tt,.gt,.t,.leg');if(!t)return;
  if(page==='start'&&t.classList.contains('t')){location.href=t.dataset.go;return}
  if(t.classList.contains('ch')&&t.closest('#strip')){focIdx=idx(t);key('Enter');return}
  if(page==='nfl'&&window.Home&&Home.isOpen()&&/\b(ht|tt|gt)\b/.test(t.className)){Home.pick(idx(t));return}
  if(page==='nfl'&&t.classList.contains('leg')&&Screens.current()?.kind==='match'&&t.closest('.legs')){Screens.pickLeg(idx(t));return}
});

/* swipes on phones: up/down = next/previous view, right = back */
let sx=0,sy=0,st0=0;
addEventListener('touchstart',e=>{const p=e.touches[0];sx=p.clientX;sy=p.clientY;st0=Date.now()},{passive:true});
addEventListener('touchend',e=>{
  if(e.touches.length||Date.now()-st0>600)return;
  const p=e.changedTouches[0],dx=p.clientX-sx,dy=p.clientY-sy;
  if(Math.abs(dy)>60&&Math.abs(dy)>2*Math.abs(dx)&&page!=='start'&&page!=='mm')key(dy<0?'ArrowDown':'ArrowUp');
  else if(dx>90&&Math.abs(dx)>2*Math.abs(dy))key('Escape');
},{passive:true});
})();
/* Portrait-phone version of the website. Appended to web.js when the site is published (see .github/workflows),
   so it is never part of the Fire TV app. It re-lays-out the same pages: all data, odds and model code is shared.
   Turn the phone sideways and the full TV board comes back. */
(function(){
if(!/^https?:$/.test(location.protocol))return;
if(/(mm|cfp|preview|playoffs|best|bets|parlays|mybets|tour)\.html/.test(location.pathname))return;   // these have their own phone layouts, below
const H=document.documentElement, V='a323155';
const page=/(cbb|pro)\.html/.test(location.pathname)?'cbb':/cfb\.html/.test(location.pathname)?'cfb':/index\.html/.test(location.pathname)?'nfl':'start';
const meta=document.querySelector('meta[name=viewport]');
const phoneSize=Math.min(screen.width,screen.height)<=600;
const upright=()=>matchMedia('(orientation: portrait)').matches;
let on=false, ready=false;
const isOn=()=>on;

/* assets for the phone version */
const add=(tag,a)=>{const x=document.createElement(tag);Object.assign(x,a);document.head.appendChild(x);return x};
function head(){
  add('link',{rel:'stylesheet',href:'phone.css?v='+V});
  add('link',{rel:'apple-touch-icon',href:'phone-icon.png'});
  add('meta',{name:'theme-color',content:'#05070c'});
  add('meta',{name:'apple-mobile-web-app-title',content:'Falcons Nest'});
}
function mode(){
  const want=phoneSize&&upright(); if(want===on)return;
  on=want;
  H.classList.toggle('phone',on);H.classList.toggle('ph-start',on&&page==='start');
  meta.content=on?'width=device-width, initial-scale=1, viewport-fit=cover':'width=1920';
  if(ready&&page!=='start'){pinned=on;resetView();sync()}
  setTimeout(()=>dispatchEvent(new Event('resize')),60);
}
if(!phoneSize)return;          // PC, tablet and TV stop here
head();mode();
const mq=matchMedia('(orientation: portrait)');
mq.addEventListener?mq.addEventListener('change',mode):mq.addListener(mode);

const I={
  back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>',
  scores:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14M6.5 10v4M17.5 10v4"/></svg>',
  bets:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/></svg>',
  chart:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16h16M8 15l4-5 3 3 5-7"/></svg>',
  sports:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/></svg>'};
const q=id=>document.getElementById(id);
const top0=()=>scrollTo(0,0);
const kids=el=>[...el.parentElement.children].indexOf(el);
const setHTML=(el,h)=>{if(el&&el.__h!==h){el.__h=h;el.innerHTML=h}};
const nfl=page==='nfl';
const cur=()=>nfl?Screens.current():null;
const homeOpen=()=>nfl&&Home.isOpen();
const onPage=()=>{const c=cur();return !!c&&!(c.fromGame||(c.kind==='detail'&&c.back&&c.back.fromGame))};

function resetView(){
  if(page==='start')return;
  if(nfl){if(!homeOpen()&&!onPage()){Screens.close();view=0;applyView()}}
  else{view=0;renderRight()}
}

/* names for the tabs of the chosen game */
function tabName(v){
  if(v==='grid'||v==='games')return 'Game';
  if(v==='score')return 'Scoring';
  if(nfl){
    const {a,h}=teams(featEv());
    if(v==='boxF'||v==='boxO'){const g=favGame();return (v==='boxF'?g.f:g.o).team.abbreviation+' box'}
    if(v==='live')return 'Live bets';
    if(v==='match')return 'Bets';
    const ab=v.slice(5);return ab+' season';
  }
  const ev=featEv(),{a,h}=sides(ev),[f,o]=favSide(ev);
  return (v==='boxF'?f:v==='boxO'?o:v==='boxA'?a:h).team.abbreviation+' box';
}

/* keep the bars, tabs and page extras in step with whatever the page just drew */
let queued=false;
const later=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;sync()})}};
function sync(){
  if(!on||!ready||page==='start')return;
  const c=cur(), pg=onPage(), hm=homeOpen();
  document.body.classList.toggle('ph-page',pg);
  q('phback').classList.toggle('off',false);
  // week and counts line
  const cnt={in:0,pre:0,post:0};(nfl?events:games).forEach(e=>cnt[state(e)]++);
  const label=nfl?(q('week').textContent||'NFL'):q('title').textContent.split(' · ')[0];
  setHTML(q('phsub'),`<b>${esc(label)}</b><span>${cnt.in?`<span class="lv">${cnt.in} live</span> · `:''}${cnt.post} final · ${cnt.pre} upcoming</span>`);
  // tabs for the game
  const ev=featEv();
  if(ev&&!pg&&!hm){
    const L=viewList();
    const t=L.map((v,i)=>`<button data-v="${esc(v)}" class="${i===view?'on':''}">${esc(tabName(v))}</button>`).join('');
    const el=q('phtabs'), was=el.__h; setHTML(el,t);
    if(was!==t){const b=el.querySelector('.on');if(b){const x=b.offsetLeft-el.offsetLeft;if(x<el.scrollLeft||x+b.offsetWidth>el.scrollLeft+el.clientWidth-24)el.scrollLeft=x-60}}
  }else setHTML(q('phtabs'),'');
  // bottom bar
  const act=!nfl?'scores':hm?'home':pg?(['parlays','daily','perf','method'].includes(c.kind)?'bets':c.kind==='tracker'?'chart':'home'):'scores';
  q('phnav').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.n===act));
  if(nfl)extras(c);
  arm();
}
const NOTES=[[/ · (▲▼ choose · OK details · ◀▶ sort|OK to choose a bet)/g,' · Tap a bet for details'],[/ · ▼ .*$/g,''],[/ · Back to return/g,'']];
function extras(c){
  const s=q('season'); if(!c||!s.firstElementChild)return;
  // remote-control wording -> touch wording
  s.querySelectorAll('.note,.ph span').forEach(n=>{if(n.children.length)return;let t=n.textContent;NOTES.forEach(([a,b])=>t=t.replace(a,b));if(t!==n.textContent)n.textContent=t});
  if(c.kind==='match'){
    const ml=s.querySelector('.ml');
    if(ml&&!ml.querySelector('.phseg')){
      const d=document.createElement('div');d.className='phseg';const so=window.__sort||'prob';
      d.innerHTML=[['prob','Chance'],['ev','Value'],['disagree','Vs market'],['uncertainty','Certainty']].map(([k,l])=>`<button data-s="${k}" class="${k===so?'on':''}">${l}</button>`).join('');
      ml.insertBefore(d,ml.querySelector('.legs'));
    }
  }
  if(['parlays','daily','perf','method'].includes(c.kind)&&!s.querySelector('.phlinks')){
    const d=document.createElement('div');d.className='phlinks';d.style.marginBottom='0';
    d.innerHTML=[['parlays','Suggested'],['daily','Daily'],['perf','Results'],['method','Method']].map(([k,l])=>`<button data-k="${k}" class="${k===c.kind?'on':''}">${l}</button>`).join('');
    s.insertBefore(d,s.firstChild);
  }
}

/* moving around */
function setTab(v){const i=viewList().indexOf(v);if(i<0)return;view=i;if(nfl)applyView();else renderRight();sync();
  const y=q('phtabs').getBoundingClientRect().top+scrollY-60;if(scrollY>y)scrollTo(0,y)}
function openGame(id){
  if(!nfl&&openPreview(games.find(g=>g.id===id)))return;   // not started: lines and matchup
  const keep=nfl&&viewList()[view]==='match'&&!homeOpen();
  pinned=true;focIdx=-1;feature(id);
  if(nfl){view=keep?viewList().indexOf('match'):0;applyView()}
  sync();top0();
}
function nav(n){
  if(n==='sports'){location.href='start.html';return}
  if(n==='home')toggleSeason();
  if(n==='scores'){
    if(nfl){Home.clearReturn();Home.close();Screens.close();view=0;applyView();renderStrip()}else{view=0;renderRight()}
  }
  if(n==='bets'||n==='chart'){Home.close();Home.clearReturn();document.body.classList.remove('bx');Screens.show(n==='bets'?'parlays':'tracker')}
  sync();top0();
}
function goBack(){
  if(!nfl){if(view!==0){view=0;renderRight()}else{location.href='start.html';return}sync();top0();return}
  const c=cur();
  if(c&&c.kind==='detail'&&c.back){Screens.back();const m=cur();if(m){m.sel=null;Screens.refresh()}}
  else if(homeOpen()||Home.hasReturn()){if(c)c.sel=null;handleBack()}
  else if(!onPage()&&view!==0){Screens.close();view=0;applyView()}
  else if(PO){location.href='playoffs.html?year='+PO;return}
  else toggleSeason();
  sync();top0();
}
/* the phone's own Back (swipe from the edge) steps back inside the page before leaving it */
let armed=false;
const atRoot=()=>nfl?homeOpen()&&!document.querySelector('#home .hm-title'):view===0;
function arm(){if(!armed&&!atRoot()){armed=true;history.pushState({fn:1},'')}}
addEventListener('popstate',()=>{if(!on||!ready)return;armed=false;if(atRoot())history.back();else goBack()});

/* swiping scrolls the page here, so it must not flip views the way it does on the wide board */
document.addEventListener('touchend',e=>{if(on)e.stopPropagation()},true);
document.addEventListener('click',e=>{
  if(!on||!ready||page==='start')return;
  const t=e.target.closest('#phback,#phnav button,#phtabs button,.phseg button,.phlinks button,.ch,.g');if(!t)return;
  e.stopPropagation();
  if(t.id==='phback')return goBack();
  if(t.closest('#phnav'))return nav(t.dataset.n);
  if(t.closest('#phtabs'))return setTab(t.dataset.v);
  if(t.closest('.phseg')){window.__sort=t.dataset.s;cur().sel=null;Screens.refresh();return}
  if(t.closest('.phlinks')){Home.clearReturn();Screens.show(t.dataset.k);top0();return}
  const list=nfl?events:games, k=kids(t)-(nfl&&t.classList.contains('ch')?NSPECIAL:0);
  if(list[k])openGame(list[k].id);
},true);
// team, matchup and bet taps are handled by web.js; start the new page at the top
document.addEventListener('click',e=>{if(on&&e.target.closest('.ht,.tt,.gt,.leg'))setTimeout(top0,30)});

addEventListener('DOMContentLoaded',()=>{
  if(page==='start'){ready=true;return}
  const st=q('stage'), hd=st.querySelector('header');
  const mk=(tag,id,html)=>{const x=document.createElement(tag);x.id=id;x.innerHTML=html||'';return x};
  const b=mk('button','phback',I.back);b.setAttribute('aria-label','Back');hd.insertBefore(b,hd.firstChild);
  st.append(mk('div','phsub'),mk('div','phtabs'),
    mk('nav','phnav',(nfl?[['home','Home'],['scores','Scores'],['bets','Parlays'],['chart','Tracker'],['sports','Sports']]:[['scores','Scores'],['sports','Sports']]).map(([k,l])=>`<button data-n="${k}">${I[k]}${l}</button>`).join('')));
  // on a phone the game summary comes first, then the box scores, bets and team pages
  const vl=window.viewList, first=nfl?'grid':'games';
  window.viewList=()=>{const L=vl();return on&&L.includes(first)?[first,...L.filter(v=>v!==first)]:L};
  if(on)pinned=true; // no auto-rotating between games while you read
  ready=true;
  const mo=new MutationObserver(later);
  mo.observe(document.body,{attributes:true,attributeFilter:['class','data-screen']});
  [nfl?'season':'right','strip','home'].forEach(id=>q(id)&&mo.observe(q(id),{childList:true}));
  sync();
});
})();

/* ---------- brackets on a phone held upright: one round at a time, full-size boxes. Turned sideways, the full board comes back ---------- */
(function(){
if(!/^https?:$/.test(location.protocol)||Math.min(screen.width,screen.height)>600)return;
const kind=(location.pathname.match(/(mm|cfp|playoffs)\.html/)||[])[1];if(!kind)return;
const H=document.documentElement,meta=document.querySelector('meta[name=viewport]'),mq=matchMedia('(orientation: portrait)');
const L=document.createElement('link');L.rel='stylesheet';L.href='phone.css?v=a323155';document.head.appendChild(L);
let sel=null,ready=false,back=!!sessionStorage.getItem({cfp:'cfp',mm:'mm',playoffs:'po'}[kind]+'-spot');
function mode(){const on=mq.matches;H.classList.toggle('phone',on);H.classList.toggle('bk',on);meta.content=on?'width=device-width, initial-scale=1, viewport-fit=cover':'width=1920';if(ready&&on)paint();setTimeout(()=>dispatchEvent(new Event('resize')),60)}
mode();mq.addEventListener('change',mode);
document.addEventListener('touchend',e=>{if(mq.matches)e.stopPropagation()},true);   // swiping scrolls; it must not press Back
const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`,or=T=>T.filter(Boolean).map(t=>esc(t.name.length>14?t.abbr:t.name)).join(' or ');
const LOGO={cfp:['logos/cfp.png','College Football Playoff'],mm:['logos/mm.png','March Madness'],playoffs:['logos/events/nfl-playoffs.png','NFL Playoffs']}[kind];
const tabs=()=>kind==='cfp'?[[0,'First Round'],[1,'Quarterfinals'],[2,'Semifinals'],[3,'Championship']]:kind==='playoffs'?[['w','Wild Card'],['d','Divisional'],['c','Conference'],['sb','Super Bowl']]
  :[...(m.opening?.length?[['o','Opening']]:[]),[0,'1st Round'],[1,'2nd Round'],[2,'Sweet 16'],[3,'Elite Eight'],[4,'Final Four'],[5,'Championship']];
const start=()=>kind==='cfp'?+String(foc||'0-0').split('-')[0]:kind==='playoffs'?m.G[foc]?.r||'w':early()&&m.opening?.length?'o':foc?.z==='next'?upNext()[foc.i]?.rd??0:foc&&MM.toGame(foc)?.rd||0;
const team=(t,x,k)=>`<div class="bkr ${x.win>=0?(x.win===k?'w':'l'):''}"><i>${t.seed??''}</i>${logo(t)}<b>${esc(t.name)}</b><u class="${x.state==='pre'?'rec':''}">${esc(x.state==='pre'?t.rec??'':t.score??'')}</u></div>`;
/* who could still land in an empty slot, and who the winner meets */
function slot(x,k){
  if(kind==='playoffs')return esc(hint(x,k));
  const f=x.rd>0&&(kind==='cfp'&&x.rd===1?m.G[0][x.g]:m.G[x.rd-1][2*x.g+k]);if(f&&f.teams.some(t=>t&&!t.tbd))return or(f.teams);
  return kind==='mm'&&x.rd===4?esc(m.pairs[x.g][k])+' winner':kind==='mm'&&x.rd===5?esc(m.pairs[k].join(' / '))+' winner':'';
}
function meets(x){
  if(x.state==='post'||!x.teams.every(Boolean))return '';
  const z=kind==='playoffs'?(/^[an]d/.test(x.k)?m.G[x.f+'d'+(1-+x.k.slice(2))]:x.r==='c'?m.G[(x.f==='a'?'n':'a')+'c']:null):kind==='cfp'&&x.rd===0?{win:0,teams:[m.G[1][x.g].teams[0]]}:m.G[x.rd]?.[x.g^1];
  const T=z&&(z.win>=0?[z.teams[z.win]]:z.teams).filter(Boolean);return T?.length?'Winner plays '+or(T):'';
}
function card(x,name,small){
  const key=kind==='playoffs'?x.k:x.rd+'-'+x.g,pre=x.state==='pre';
  const at=kind!=='playoffs'?when(x)+(kind==='mm'&&x.date&&x.net?' · '+esc(x.net):''):x.id&&(x.timeSet||!S[x.r==='c'?x.k:x.r==='sb'?'sbd':x.r])?when(x):x.r==='sb'?S.sbd:x.r==='c'?S[x.k]:S[x.r];
  const pic=kind==='cfp'&&x.bowl?CFP.bowlLogo(x.bowl+' Bowl'):null,known=x.teams.every(t=>t&&!t.tbd);
  const rows=kind==='mm'&&me()&&x.rd>0?lines(x):[0,1].map(k=>x.teams[k]&&!x.teams[k].tbd?team(small?{...x.teams[k],name:x.teams[k].abbr}:x.teams[k],x,k):`<div class="bkr e"><b>${slot(x,k)}</b></div>`).join('');
  return `<div class="bkc${x.state==='in'?' live':''}${known?' tap':''}" data-g="${key}">${pic||name||!small?`<div class="bkh"><div>${name?`<b>${esc(name)}</b>`:''}<span>${pre?at||'':esc(x.detail)}</span></div>${pic?`<img src="${pic}" alt="">`:''}</div>`:''}${rows}${small?`<div class="bkf">${pre?at||'':esc(x.detail)}</div>`:''}${[pre&&x.line?esc(x.line):'',small?'':meets(x)].filter(Boolean).map(t=>`<div class="bkf">${t}</div>`).join('')}</div>`;
}
function body(){
  if(kind==='cfp')return (m.champion&&sel===3?`<div class="bkw"><span>Champion</span><span>${logo(m.champion)}${esc(m.champion.name)}</span></div>`:'')+[...m.G[sel]].sort((a,b)=>new Date(a.date||0)-new Date(b.date||0)).map(x=>card(x,x.rd===3?'National Championship':x.bowl?x.bowl+' Bowl':'')).join('')+(sel===3&&m.G[3][0].venue||S.city&&sel===3?`<p class="bkn">${esc(S.city||m.G[3][0].venue)}</p>`:'');
  if(kind==='playoffs'){
    const conf=f=>`<div class="bkv"><img src="logos/events/${f}fc.png" alt="${f.toUpperCase()}FC">${m.projected?'<span>If the season ended today</span>':''}</div>`,G=f=>Object.values(m.G).filter(x=>x.f===f&&x.r===sel);
    if(sel==='sb')return `${YEAR===2026?'<img class="bks" src="logos/sb-2026.png" alt="Super Bowl LXI">':''}${m.champion?`<div class="bkw"><span>Champions</span><span>${logo(m.champion)}${esc(m.champion.name)}</span></div>`:''}${card(m.G.sb,S.sb||'Super Bowl')}`;
    const hunt=f=>m.projected&&sel==='w'&&m.hunt[f].length?`<h3>Still in the hunt</h3><div class="bkhunt">${m.hunt[f].slice(0,4).map(t=>`<span>${logo(t)}${esc(t.name)}<small>${esc(t.rec)}</small></span>`).join('')}</div>`:'';
    return ['a','n'].map(f=>conf(f)+(sel==='w'&&m.bye[f]?`<div class="bkc"><div class="bkr"><i>${m.bye[f].seed??''}</i>${logo(m.bye[f])}<b>${esc(m.bye[f].name)}</b><u class="rec">First-round bye</u></div></div>`:'')+G(f).map(x=>card(x)).join('')+hunt(f)).join('');
  }
  if(sel==='o')return `<p class="bkn">These don’t count toward picks.</p><div class="bk2">${m.opening.map(x=>`<div class="bkc tap${x.state==='in'?' live':''}" data-o="${esc(x.id)}">${[0,1].map(k=>x.teams[k]&&!x.teams[k].tbd?team({...x.teams[k],name:x.teams[k].abbr},{...x,win:x.state==='post'?(x.teams[0].winner?0:1):-1},k):'<div class="bkr e"><b></b></div>').join('')}<div class="bkf">${x.state==='pre'?when(x):esc(x.detail)}${x.net?' · '+esc(x.net):''}</div></div>`).join('')}</div>`;
  const G=m.G[sel],any=x=>x.teams.some(Boolean)||slot(x,0)||slot(x,1);
  const win=sel===5&&m.champion?`<div class="bkw"><span>Champion</span><span>${logo(m.champion)}${esc(m.champion.name)}</span></div>`:'';
  if(sel>=4)return win+G.map(x=>card(x,sel===5?'Championship':m.pairs[x.g].join(' vs '))).join('')+'<p class="bkn">Ford Field, Detroit</p>'.repeat(YEAR===2027?1:0);
  const n=8>>sel;return [0,1,2,3].map(r=>{const C=G.filter(x=>Math.floor(x.g/n)===r),K=C.filter(any);return `<h3>${esc(m.regions[r])}</h3>`+(K.length?`<div class="${sel<3?'bk2':''}">${K.map(x=>card(x,'',sel<3)).join('')}</div>`:`<p class="bkn">${esc(when(C[0]))||'Not set yet'}</p>`)}).join('');
}
function paint(){
  const box=document.getElementById('phbr');if(!box)return;
  if(!m||m.phase==='empty'){box.innerHTML=`<img class="bkl" src="${LOGO[0]}" alt="${LOGO[1]}"><p class="bkn">${m?'The bracket isn’t out yet.':document.querySelector('#board .none')?.firstChild?.textContent||'Loading…'}</p>`;return}
  const T=tabs();if(sel==null||!T.some(t=>t[0]===sel))sel=start();
  const old=box.querySelector('.bkt'),x=old?old.scrollLeft:0,P=kind==='mm'&&people.length?`<div class="bkt ppl">${['Results',...people.map(p=>p.name)].map((n,i)=>`<button data-t="${i}" class="${i===view?'on':''}">${esc(n)}${i?' '+people[i-1].right:''}</button>`).join('')}</div>`:'';
  box.innerHTML=`<img class="bkl" src="${LOGO[0]}" alt="${LOGO[1]}"><div class="bkt" id="bkt">${T.map(([k,n])=>`<button data-r="${k}" class="${k===sel?'on':''}">${n}</button>`).join('')}</div>${P}${body()}${kind==='mm'?'':`<p class="bkn cr">${kind==='cfp'?'Bowl logos':'Logos'} courtesy of <a href="https://www.sportslogos.net/">SportsLogos.Net</a></p>`}`;
  const t=box.querySelector('.bkt'),o=t.querySelector('.on');if(old)t.scrollLeft=x;if(o&&(o.offsetLeft<t.scrollLeft||o.offsetLeft+o.offsetWidth>t.scrollLeft+t.clientWidth))t.scrollLeft=o.offsetLeft-90;
  if(back){back=false;const g=kind==='mm'?foc&&MM.toGame(foc):null;box.querySelector(`[data-g="${kind==='mm'?g&&g.rd+'-'+g.g:foc}"]`)?.scrollIntoView({block:'center'})}   // coming back from a game: same spot
}
addEventListener('DOMContentLoaded',()=>{
  const st=document.getElementById('stage'),hd=st.querySelector('header'),mk=(tag,id,html)=>{const e=document.createElement(tag);e.id=id;e.innerHTML=html;return e};
  const b=mk('button','phback',ic('<path d="M15 5l-7 7 7 7"/>'));b.setAttribute('aria-label','Back');b.onclick=()=>handleBack();hd.insertBefore(b,hd.firstChild);
  const nav=mk('nav','phnav',`<button class="on" data-n="t">${ic('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8"/>')}Tournaments</button><button data-n="b">${ic('<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM9 7v10"/>')}Bets</button><button data-n="s">${ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>')}Sports</button>`);
  nav.onclick=e=>{const n=e.target.closest('button')?.dataset.n;if(n==='t')handleBack();if(n==='b')location.href='tour.html?t='+{cfp:'cfp',mm:'mm',playoffs:'po'}[kind]+'&from=tour';if(n==='s')location.href='start.html'};
  st.append(mk('div','phbr',''),nav);
  st.addEventListener('click',e=>{const t=e.target.closest('[data-r]');if(t){sel=/^\d$/.test(t.dataset.r)?+t.dataset.r:t.dataset.r;paint();const y=document.getElementById('bkt').getBoundingClientRect().top+scrollY-60;if(scrollY>y)scrollTo(0,y)}});
  const tv=window.draw;window.draw=function(){tv();if(mq.matches)paint()};   // every refresh of the board redraws the phone page too
  ready=true;if(mq.matches)paint();
});
})();

/* ---------- betting pages on a phone: touch wording, and Anytime / First / 2 or more as buttons ---------- */
(function(){
if(!/^https?:$/.test(location.protocol)||Math.min(screen.width,screen.height)>600||!/(preview|best)\.html/.test(location.pathname))return;
const H=document.documentElement,up=()=>H.classList.contains('ph'),L=document.createElement('link');L.rel='stylesheet';L.href='phone.css?v=a323155';document.head.appendChild(L);
H.dataset.tg='0';
document.addEventListener('touchend',e=>{if(up())e.stopPropagation()},true);
function touch(){
  const f=document.querySelector('.pfoot'),n=f?.lastChild;
  if(n?.nodeType===3&&/[▲◀]/.test(n.data))n.data=n.data.replace(/\s*[▲◀].*$/,document.querySelector('tr[data-p]')?' Tap a player to see his games.':'');
  const g=document.getElementById('toprops');if(g&&/^▼/.test(g.textContent))g.textContent='Line moves and player props ›';
  const b=document.getElementById('bets');if(b&&/^OK: /.test(b.textContent))b.textContent='Suggested bets for this game ›';
  const p=document.querySelector('.props');
  if(p&&p.querySelector('.pt.td')&&!document.querySelector('.tgs')){const d=document.createElement('div');d.className='tgs';d.innerHTML=['Anytime','First','2 or more'].map((t,i)=>`<b data-tg="${i}"${String(i)===H.dataset.tg?' class="on"':''}>${t}</b>`).join('');p.before(d)}
}
document.addEventListener('click',e=>{const t=e.target.closest('.tgs b');if(!t)return;e.stopPropagation();H.dataset.tg=t.dataset.tg;document.querySelectorAll('.tgs b').forEach(b=>b.classList.toggle('on',b===t))},true);
addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('body');if(!b)return;new MutationObserver(touch).observe(b,{childList:true,subtree:true});touch()});
})();
