/* Live prices for the pages that show many games at once (Best Prices, Suggested bets, Parlays). They open with the saved file, then ask the live service
   (live/worker.js) for each game on screen, a few at a time. The service keeps one answer per game for everyone, so a repeat visit costs nothing. */
(function(root){
const KEEP=20*6e4;   // a price nobody has checked for this long is shown as old, never as a find
const age=(f,id,now=Date.now())=>{const t=f?.at?.[id];return t?now-new Date(t):Infinity};
/* put a live answer into the file; an older one is ignored */
function merge(f,id,j){if(!f||!j?.at||new Date(j.at)<=new Date(f.at?.[id]||0))return false;
  (f.at=f.at||{})[id]=j.at;(f.sharp=f.sharp||{});if(j.delayed)f.sharp[id]=1;else delete f.sharp[id];
  if(j.lines&&Object.keys(j.lines).length)(f.games=f.games||{})[id]=j.lines;if(j.props?.length)(f.props=f.props||{})[id]={at:j.at,list:j.props};return true}
const got={},asked={};let last=Date.now();
/* ids already answered on this page go back in after the saved file is read again */
const restore=(sp,f)=>{for(const k in got){const [s,id]=k.split('|');if(s===sp&&f?.ev?.[id])merge(f,id,got[k])}};
/* L = [{sp,id,f,max}], most wanted first; f = () => that sport's file, since the file can be read again meanwhile. max = how old (ms) is still fine; need = ask even if the price is fresh (its bet ids are missing); force = ask now, however recently it was asked. each() runs as answers land */
async function run(L,each,n=4){if(!root.LIVE_URL||root.document?.hidden)return 0;const seen=new Set(),q=L.filter(x=>{const k=x.sp+'|'+x.id;if(seen.has(k)||!x.force&&(!x.need&&age(x.f(),x.id)<=x.max||Date.now()-(asked[k]||0)<Math.min(x.max,12e4)))return false;seen.add(k);return true});let i=0,hit=0;
  await Promise.all(Array.from({length:n},async()=>{while(i<q.length){const x=q[i++],k=x.sp+'|'+x.id;asked[k]=Date.now();
    try{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000),r=await fetch(`${root.LIVE_URL}/live?sport=${x.sp}&event=${encodeURIComponent(x.id)}&max=${Math.round(x.max/1000)}${x.slips?'&slips=1':''}`,{signal:c.signal});clearTimeout(t);const j=r.ok?await r.json():null;
      if(j?.at){got[k]=j;if(merge(x.f(),x.id,j)||x.need&&j.slips){hit++;each&&each(x,j)}}}catch(e){}}}));return hit}
if(root.addEventListener)for(const e of ['keydown','pointerdown','scroll'])root.addEventListener(e,()=>{last=Date.now()},{passive:true,capture:true});
/* a TV left on the page slows down after 15 minutes without a button press */
const idle=()=>Date.now()-last>15*6e4;
const api={merge,restore,run,age,idle,KEEP};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Fresh=api;
})(typeof window!=='undefined'?window:globalThis);
