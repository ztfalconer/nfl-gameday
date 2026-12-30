/* Shared by Suggested bets, Parlays and Live Bets: layout, loading, cards, and the code that opens a bet slip on a phone. */
const SPT=window.SPORT||'nfl';   // tour.html also uses these for the college tournaments
const Q=new URLSearchParams(location.search),$=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const PHONE=/^https?:/.test(location.protocol)&&Math.min(screen.width,screen.height)<=600;
function fit(){
  if(PHONE){const up=matchMedia('(orientation: portrait)').matches,m=document.querySelector('meta[name=viewport]'),v=up?'width=device-width, initial-scale=1, viewport-fit=cover':'width=1920';document.documentElement.classList.toggle('ph',up);if(m.content!==v)m.content=v;if(up){$('stage').removeAttribute('style');return}}
  const W=document.documentElement.clientWidth||innerWidth,H=document.documentElement.clientHeight||innerHeight,s=Math.min(W/1920,H/1080),st=$('stage');st.style.transform=`scale(${s})`;st.style.left=((W-1920*s)/2)+'px';st.style.top=((H-1080*s)/2)+'px'}
addEventListener('resize',fit);fit();setTimeout(fit,500);
const RAW='https://raw.githubusercontent.com/ztfalconer/nfl-gameday/',five=()=>Math.floor(Date.now()/3e5),get=async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw new Error(r.status);return r.json()};
const dt=(d,o)=>new Date(d).toLocaleString('en-US',{timeZone:'America/New_York',...o}),when=d=>dt(d,{weekday:'short',hour:'numeric',minute:'2-digit'}).replace(',','');
const NFLLOGO=a=>`https://a.espncdn.com/i/teamlogos/nfl/500-dark/${String(a).toLowerCase()}.png`,CLOGO=a=>{const e=Object.values(D.file?.ev||{}).flatMap(e=>[e.a,e.h]).find(s=>s[1]===a);return e?teamLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500-dark/${e[0]}.png`):''},img=a=>`<img src="${SPT==='nfl'?NFLLOGO(a):/nba|nhl/.test(SPT)?`https://a.espncdn.com/i/teamlogos/${SPT}/500-dark/${String(a).toLowerCase()}.png`:CLOGO(a)}" alt="" onerror="this.onerror=()=>this.style.visibility='hidden';this.src=this.src.replace('500-dark','500')">`;
/* everything the NFL pages read. A file that's missing is simply left out */
let D={},wxs={};
async function loadAll(){if(SPT!=='nfl'){const X=window.EXTRA_URL||RAW+'cfb-data/',t='?t='+five(),[file,log]=await Promise.all([SPT+'.json','parlog.json'].map((n,i)=>get((i?X:RAW+'cfb-data/')+n+t).catch(()=>null)));D={...D,file:file||D.file,log:log||D.log,links:D.links||{g:{}}};putBack();return D}
  const X=window.EXTRA_URL||RAW+'cfb-data/',t='?t='+five(),soft=u=>get(u).catch(()=>null);
  const [season,file,links,joint,log,board]=await Promise.all([soft(RAW+'data/data.json'+t),soft(RAW+'cfb-data/nfl.json'+t),soft(X+'links.json'+t),soft(X+'joint.json'+t),soft(X+'parlog.json'+t),soft('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard')]);
  const nx=board&&Preview.nextWeek(board),b2=nx?await soft('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'+nx):null;
  D={season:season||D.season,file:file||D.file,links:links||D.links,joint:joint||D.joint,log:log||D.log,evs:(b2||board)?.events||D.evs||[]};putBack();return D}
/* the saved file first, then live prices for the games on the page, with the books' bet ids so the codes match what's shown */
const SLIPS={};
/* kickoff forecasts for the week's outdoor games, so the chances can use them */
const FC={};
async function forecasts(redraw){if(SPT!=='nfl'||!window.Wx)return;let n=0;await Promise.all((D.evs||[]).filter(e=>D.file?.ev?.[e.id]&&new Date(e.date)>Date.now()).map(async e=>{const w=await Wx.get(e.competitions[0].venue,e.date).catch(()=>null),v=w&&{q:w.q.slice(0,1),wind:w.wind,rain:w.rain,snow:w.snow,line:w.line};if(w&&JSON.stringify(v)!==JSON.stringify(FC[e.id])){FC[e.id]=v;n++}}));if(n&&!$('qr')){putBack();redraw()}}
function putBack(){if(D.file){D.file.wx=FC;Fresh.restore(SPT,D.file)}for(const id in SLIPS){D.links=D.links||{g:{}};D.links.g[id]={dk:{...D.links.g[id]?.dk,...SLIPS[id].dk},fd:{...D.links.g[id]?.fd,...SLIPS[id].fd}}}}
async function freshen(ids,max,redraw){if(!D.file||!ids.length)return;let t=0;const show=()=>{if(!$('qr')){putBack();redraw()}};
  const n=await Fresh.run(ids.map(id=>({sp:SPT,id,max,slips:1,need:!SLIPS[id]&&!Object.keys(D.links?.g?.[id]?.dk||{}).length,f:()=>D.file})),(x,j)=>{if(j.slips)SLIPS[x.id]=j.slips;if(Date.now()-t>2000){t=Date.now();show()}});if(n)show()}
const asOf=ids=>{const T=ids.map(i=>D.file?.at?.[i]).filter(Boolean).map(x=>+new Date(x));if(!T.length)return '';const o=Math.min(...T);return Date.now()-o>Fresh.KEEP?`<b style="color:#ffc93c">Some prices are from ${dt(o,{hour:'numeric',minute:'2-digit'})}: checking for newer ones.</b> `:`Prices checked ${dt(o,{hour:'numeric',minute:'2-digit'})}. `};
const F=Preview.fmt,pc=v=>v>=.095?Math.round(v*100)+'%':v>=.01?(v*100).toFixed(0)+'%':'under 1%',money=v=>'$'+(v>=100?Math.round(v).toLocaleString('en-US'):v.toFixed(v<10?2:0));
/* cards on screen; each keeps what the bet-slip code needs */
let CARDS=[],foc=-1;
const bookImg=b=>`<img src="logos/${b}.png" alt="${Picks.NAME[b]}">`;
function slipOf(c){return Picks.link(c.legs,c.bk,D.links)}
function reg(c){CARDS.push(c);const u=slipOf(c);return {i:CARDS.length-1,u,btn:u?`<a class="open" href="${esc(u)}" target="_blank" rel="noopener">Open in ${Picks.NAME[c.bk]}</a>`:''}}
const bar=(p,n,bad)=>`<div class="g"><u style="width:${Math.min(100,p*100)}%"></u>${n!=null?`<em style="left:${Math.min(99.5,n*100)}%"></em>`:''}</div>`;
function legRow(x,b,opp,rec=1){const v=x.px[b];let im,n,d;if(x.t==='prop'){im=img(x.team);n=x.p;d=x.bet.replace('passing yards','pass yards').replace('receiving yards','rec yards').replace('rushing yards','rush yards')+(rec&&x.hist?` · ${x.hist.hit} of ${x.hist.n}`:'')}else if(x.t==='TOT'){im=`<span class="ou">${x.side==='over'?'O':'U'}</span>`;n=Picks.teamBet(x);d=`${x.an} at ${x.hn}`}else{im=img(x.team);n=Picks.nick(x);d=x.t==='ML'?'to win':Picks.teamBet(x).replace(Picks.nick(x)+' ','')+' spread'}
  return `<div class="lg">${im}<div><b>${esc(n)}</b><small>${esc(d)}</small></div><div class="r"><b>${v!=null?F(v):'–'}</b><small>${opp&&x.t!=='TOT'&&x.a?x.a+' at '+x.h+' · ':''}${pc(x.m)}</small></div></div>`}
/* the full-screen code */
const HOME={dk:'https://sportsbook.draftkings.com/',fd:'https://sportsbook.fanduel.com/'};
/* no code yet: ask for this bet's games once more, then show it. If the book really has no id for a leg, the code opens its app and the legs are listed */
async function getIds(c){const ids=[...new Set(c.legs.map(x=>x.gid))].filter(Boolean);await Fresh.run(ids.map(id=>({sp:SPT,id,max:18e5,slips:1,need:1,force:1,f:()=>D.file})),(x,j)=>{if(j.slips)SLIPS[x.id]=j.slips});putBack()}
function openQR(c=CARDS[foc],tried){if(!c)return;const own=slipOf(c);if(!own&&!tried){closeQR();const w=document.createElement('div');w.id='qr';w.innerHTML='<div class="none" style="top:440px">Getting the code…</div>';$('stage').appendChild(w);getIds(c).catch(()=>{}).then(()=>{if(w.isConnected)openQR(c,1)});return}
  const u=own||HOME[c.bk]||HOME.dk;closeQR();const d=document.createElement('div');d.id='qr';d.className=c.legs.length>6?'lots':'';
  const q=qrcode(0,'M');q.addData(u,'Byte');q.make();const n=q.getModuleCount();let p='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))p+=`M${x} ${y}h1v1h-1z`;
  d.dataset.url=u;d.innerHTML=`<div class="code"><svg viewBox="-2 -2 ${n+4} ${n+4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n+4}" height="${n+4}" fill="#fff"/><path d="${p}"/></svg></div><div><h1>${bookImg(c.bk)}${own?'Scan to open in':'Scan to open'} ${Picks.NAME[c.bk]}</h1><ul>${c.legs.map(x=>`<li>${esc(x.t==='prop'?x.p+' ':'')}${esc(x.t==='prop'?x.bet:Picks.teamBet(x)+(x.t==='TOT'?` (${x.a} at ${x.h})`:''))}<small>${F(x.px[c.bk])}</small></li>`).join('')}</ul>
    <p>${own?'Point your phone’s camera at the code. The bet loads in the slip; you check it and place it yourself.':`${Picks.NAME[c.bk]} doesn’t give a ready-made slip for this one. The code opens the app; add ${c.legs.length>1?'these legs':'this bet'} yourself.`}</p>${c.floor!=null?`<p>${c.ask?'Only worth it at':'Still a fair price down to'} <b>${F(c.floor)}</b>${c.ask?' or better':''}. If the slip shows worse, pass.</p>`:''}<p class="note">Back to close</p></div>`;$('stage').appendChild(d)}
const closeQR=()=>{const q=$('qr');q?.remove();return !!q};
const markCards=()=>document.querySelectorAll('.cd').forEach(e=>e.classList.toggle('foc',+e.dataset.i===foc&&!document.documentElement.classList.contains('ph')));
/* remote: left and right pick a card and run on to the next game or tab; OK shows the code */
function cardKeys({past,up,down,back,ok}){window.handleBack=()=>closeQR()||back();window.toggleSeason=()=>{location.href='start.html'};
  addEventListener('keydown',e=>{const k=e.key;if(k==='Escape'||k==='Backspace'){handleBack();e.preventDefault();return}if(!/^Arrow|^Enter$|^ $/.test(k))return;e.preventDefault();if($('qr')){if(k==='Enter'||k===' ')closeQR();return}
    if(k==='Enter'||k===' '){ok?ok(foc):openQR();return}
    if(k==='ArrowDown')return down&&down();if(k==='ArrowUp')return up&&up();
    const n=foc+(k==='ArrowRight'?1:-1);if(n<0||n>=CARDS.length)return past&&past(k==='ArrowRight'?1:-1);foc=n;markCards()});
  document.addEventListener('click',e=>{if(e.target.closest('a.open'))return;if(e.target.closest('#qr')){closeQR();return}const c=e.target.closest('.cd');if(c&&c.dataset.i!=null&&!document.documentElement.classList.contains('ph')){foc=+c.dataset.i;markCards();ok?ok(foc):openQR()}})}
const record=k=>{const t=D.log?.tot?.[k];return t?.n?`Practice record for these: ${t.w}-${t.l}${t.profit?`, ${t.profit>0?'up':'down'} $${Math.abs(Math.round(t.profit)).toLocaleString('en-US')} at $100 each`:''}.`:''};
const modelRecord=()=>{const s=D.season?.tracker?.strategies?.[0];return s?.settled?`The model’s own picks this season: ${s.w}-${s.l}, ${s.roi>=0?'up':'down'} ${Math.abs(s.roi*100).toFixed(0)}%.`:''};
