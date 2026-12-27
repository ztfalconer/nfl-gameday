/* Converts the closing market to a chance at the bet's original line when the line moved.
   Player stats: finds the player-size whose outcome distribution (real 2021-26 results, line-shift.json) matches the closing price, then reads it at the bet line.
   Game lines: normal approximation with the usual spreads of results (13.5 margin, 10.5 total). Used for tracking only, never for predictions. */
const T=require('./line-shift.json');
const lerp=(xs,ys,x)=>{if(x<=xs[0])return ys[0];const n=xs.length;if(x>=xs[n-1])return ys[n-1];let a=0,b=n-1;while(b-a>1){const m=(a+b)>>1;if(xs[m]<=x)a=m;else b=m}return ys[a]+(ys[b]-ys[a])*(x-xs[a])/(xs[b]-xs[a])};
function atLeast(stat,m,t){ // chance of reaching t for a player projected at m
  const K=T[stat],g=K.g,count=stat==='rec.rec';if(t<=0)return 1;
  const f=Math.min(g.length-1.000001,Math.max(0,(Math.log(m)-g[0])/(g[1]-g[0]))),i=Math.floor(f),w=f-i,x=count?t:t/m;
  const at=S=>count?S[Math.min(S.length,Math.max(1,Math.floor(x)))-1]:(x<K.k[0]?1:lerp(K.k,S,x));
  return Math.min(.999,Math.max(.001,(1-w)*at(K.S[i])+w*at(K.S[i+1])));
}
function propOver(stat,pClose,closeLine,betLine){
  if(!T[stat]||closeLine===betLine)return pClose;
  const a=Math.floor(closeLine)+1,b=Math.floor(betLine)+1;let best=null;
  for(let i=0;i<240;i++){const m=Math.exp(Math.log(.05)+i*(Math.log(450)-Math.log(.05))/239),e=Math.abs(atLeast(stat,m,a)-pClose);if(!best||e<best.e)best={e,m}}
  return Math.min(.99,Math.max(.01,pClose+atLeast(stat,best.m,b)-atLeast(stat,best.m,a)));
}
const Phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
function shiftNormal(p,z){let lo=-6,hi=6;for(let i=0;i<50;i++){const m=(lo+hi)/2;if(Phi(m)<p)lo=m;else hi=m}return Phi((lo+hi)/2+z)}
module.exports={atLeast,propOver,shiftNormal,Phi};
