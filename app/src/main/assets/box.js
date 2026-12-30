/* Box scores as large as the panel allows. fitBox(el): the tables in el grow together until they fill the height or the width, then rows share what's left.
   Sizes come from --k (1 = the smallest) and --pad. The phone layout keeps its own sizes. */
(function(){
const s=document.createElement('style'),z=n=>`calc(${n}px*var(--k))`;
s.textContent=`.fit .bt{font-size:${z(24)}}.fit .bt th{font-size:${z(15.5)};padding:4px 6px}.fit .bt td{padding:var(--pad) 6px}.fit .bt td:first-child{max-width:${z(290)}}.fit .bt td .jn,.fit .bt td .ps{font-size:${z(15.5)}}.fit .bt.cfb tr.sec th:first-child,.fit .bt caption{font-size:${z(19)}}.fit.two .bt td{padding:var(--pad) 5px}.fit.two .bt th{padding:2px 4px}.fit.two .bt td:first-child{max-width:${z(180)}}`;
document.head.appendChild(s);
window.fitBox=(el,max=1.55,two)=>{
  const T=[...el.querySelectorAll('.bt')];el.classList.remove('fit','two');
  if(!T.length||document.documentElement.classList.contains('phone'))return;
  el.classList.add('fit');if(two)el.classList.add('two');
  const set=(k,p)=>{el.style.setProperty('--k',k);el.style.setProperty('--pad',p+'px')};
  const ok=()=>{const r=el.getBoundingClientRect(),f=r.height/el.offsetHeight||1,b=r.bottom-8*f;   // f: the stage is scaled to the screen
    return T.every(t=>{const q=t.getBoundingClientRect(),w=t.parentElement.getBoundingClientRect();return q.bottom<=b&&q.right<=w.right-(two?0:15*f)+.5})};
  let lo=1,hi=max,p=5;
  set(1,p);if(!ok()){p=2;set(1,p);if(!ok()){lo=.82;hi=1}}   // a very full one: tighter rows first, then smaller
  set(hi,p);if(ok())lo=hi;else for(let i=0;i<7;i++){const m=(lo+hi)/2;set(m,p);ok()?lo=m:hi=m}
  for(set(lo,p);p<13;p++){set(lo,p+1);if(!ok())break}set(lo,p);
};
})();
