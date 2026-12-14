/* Betting math used by every model version. Runs on the TV and in the GitHub data job.
   Rules: never invent a price; remove vig only with both sides of the same market;
   EV only from a real price; thresholds follow sportsbook settlement rules. */
(function(root){
const isNum=x=>typeof x==='number'&&isFinite(x);
const toNum=x=>{if(x==null||x==='')return null;const v=typeof x==='number'?x:parseFloat(String(x).replace('+',''));return isFinite(v)&&v!==0?v:null};

/* American <-> decimal */
function americanToDecimal(a){a=toNum(a);if(a==null)return null;return a>0?1+a/100:1+100/Math.abs(a)}
function decimalToAmerican(d){if(!isNum(d)||d<=1)return null;return d>=2?Math.round((d-1)*100):Math.round(-100/(d-1))}
/* implied probability of a single price (includes vig) */
function impliedProb(a){const d=americanToDecimal(a);return d==null?null:1/d}
/* break-even win probability for a price, accounting for a push probability */
function breakEven(a,pPush){const d=americanToDecimal(a);if(d==null)return null;pPush=pPush||0;return (1-pPush)/d}

/* vig removal: only for two complementary prices of the same market (same line, book, time) */
function devig(aPrice,bPrice){
  const ia=impliedProb(aPrice), ib=impliedProb(bPrice);
  if(ia==null||ib==null)return null;
  const s=ia+ib;return {a:ia/s,b:ib/s,overround:s-1};
}

/* expected value per 1 unit staked.
   win/push/loss probabilities must sum to 1 (loss is derived if omitted). */
function ev(price,pWin,pPush){
  const d=americanToDecimal(price);if(d==null||!isNum(pWin))return null;
  pPush=pPush||0;const pLoss=1-pWin-pPush;
  return pWin*(d-1)-pLoss;
}

/* threshold rules
   '50+'        -> win if x >= 50               (milestone)
   'over 50.5'  -> win if x >= 51
   'over 50'    -> win if x > 50, push if x == 50
   'under 50.5' -> win if x <= 50
   'under 50'   -> win if x < 50, push if x == 50 */
function settle(x,kind,line){
  if(!isNum(x))return 'void';
  if(kind==='atLeast')return x>=line?'win':'loss';
  if(kind==='over'){if(x>line)return 'win';if(x===line)return 'push';return 'loss'}
  if(kind==='under'){if(x<line)return 'win';if(x===line)return 'push';return 'loss'}
  throw new Error('unknown threshold kind '+kind);
}
/* probabilities of win / push / loss from a list of simulated or historical integer outcomes */
function probsFromSamples(samples,kind,line){
  let w=0,p=0,n=0;for(const x of samples){if(!isNum(x))continue;n++;const r=settle(x,kind,line);if(r==='win')w++;else if(r==='push')p++}
  return n?{win:w/n,push:p/n,loss:(n-w-p)/n,n}:null;
}
/* binomial standard error for a simulated probability, to avoid false precision */
function simSE(p,n){return n>0?Math.sqrt(Math.max(p*(1-p),1/n)/n):null}

/* combined price of a standard (non same-game) parlay: product of decimal prices.
   Returns null unless every leg has a real price. Same-game parlays are never priced this way. */
function parlayPrice(prices){
  if(!prices.length||prices.some(x=>toNum(x)==null))return null;
  return decimalToAmerican(prices.reduce((a,x)=>a*americanToDecimal(x),1));
}

const api={americanToDecimal,decimalToAmerican,impliedProb,breakEven,devig,ev,settle,probsFromSamples,simSE,parlayPrice,toNum};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Odds=api;
})(typeof window!=='undefined'?window:globalThis);
