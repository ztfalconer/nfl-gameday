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
