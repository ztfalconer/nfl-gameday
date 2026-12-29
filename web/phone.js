/* Portrait-phone version of the website. Appended to web.js when the site is published (see .github/workflows),
   so it is never part of the Fire TV app. It re-lays-out the same pages: all data, odds and model code is shared.
   Turn the phone sideways and the full TV board comes back. */
(function(){
if(!/^https?:$/.test(location.protocol))return;
if(/(mm|cfp|preview|playoffs)\.html/.test(location.pathname))return;   // the brackets keep their full board; they have no portrait layout yet
const H=document.documentElement, V='__WEBV__';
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
