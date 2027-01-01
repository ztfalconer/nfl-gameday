/* The tabs that join a sport's betting pages: prices (best.html), picks and parlays (tour.html), and for the NFL the model's own parlay page (parlays.html).
   from = where Back goes: nothing = the pick-a-sport page, tour = Tournaments, nfl = the NFL home. */
(function(root){
const FROM=typeof location==='undefined'?'':new URLSearchParams(location.search).get('from')||'';
function list(v,from=FROM){const q=/^(tour|nfl)$/.test(from)?'&from='+from:'',t=(n,l)=>['t'+n,l,`tour.html?t=${v}&tab=${n}${q}`],p=(n,l)=>['p'+n,l,`parlays.html?tab=${n}${q}`];
  return [['prices','Best prices',`best.html?s=${v}${q}`],t(0,'Best bets'),...(v==='nfl'?[p(0,'Player parlays'),p(2,'Same game'),p(1,'Team parlays'),p(3,'Daily yards'),p(4,'Daily TDs')]:[t(1,'Player parlays'),t(2,'Same game'),t(3,'Team parlays')])]}
const html=(L,on,hi)=>L.map(([k,l,u],i)=>`<b data-nav="${u}" data-k="${k}" class="${k===on?'on':''}${i===hi?' hf':''}">${l}</b>`).join('');
/* the page before or after this one, wrapping round */
const step=(L,on,d)=>L[(L.findIndex(x=>x[0]===on)+d+L.length)%L.length];
const back=()=>FROM==='tour'?'start.html?tournaments=1':FROM==='nfl'?'index.html':'best.html';
const api={list,html,step,back,FROM};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BetNav=api;
})(typeof window!=='undefined'?window:globalThis);
