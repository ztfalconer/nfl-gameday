/* One-off check of PropLine (free, 1,000 requests a day) against the prices already saved from The Odds API. node tools/propline-check.js cfb.json nfl-odds.jsonl  env PROPLINE_KEY */
const fs=require('fs'),P=require('../app/src/main/assets/preview-core.js'),OH=require('./lib/odds-history.js'),K=(process.env.PROPLINE_KEY||'').trim(),B='https://api.prop-line.com/v1';
const J=async p=>{await new Promise(r=>setTimeout(r,350));const r=await fetch(B+p,{headers:{'X-API-Key':K}});if(!r.ok)throw new Error(r.status+' '+p+' '+(await r.text()).slice(0,200));J.h=Object.fromEntries([...r.headers].filter(([k])=>/limit|quota|remain/i.test(k)));return r.json()};
const M='player_pass_yds,player_rush_yds,player_reception_yds,player_receptions,player_anytime_td',main=b=>/^(draftkings|fanduel)$/.test(b.key);
const cnt=l=>{const c={};l.forEach(x=>['dk','fd'].forEach(b=>x[b]&&(c[b+' '+x.m]=(c[b+' '+x.m]||0)+1)));return c};
function compare(ours,theirs){for(const b of ['dk','fd']){let n=0,line=0,price=0,only=0;const off=[];const T=new Map(theirs.map(x=>[P.person(x.p)+x.m,x]));
  for(const x of ours){if(!x[b])continue;const y=T.get(P.person(x.p)+x.m)?.[b];if(!y){only++;continue}n++;const same=x[b][0]===y[0];if(same)line++;if(same&&x[b][1]===y[1])price++;else off.push(`${x.p} ${x.m} ${x[b]} vs ${y}`)}
  console.log(' ',b,'in both',n,'same line',line,'same line+price',price,'missing at PropLine',only,'| differ:',off.slice(0,12).join(' ; '))}}
(async()=>{const PL=require('./lib/propline.js'),c=PL.client(K),d=JSON.parse(fs.readFileSync(process.argv[2])),I={a:'2390',h:'254'},id='401874299';
  const x=PL.find(await c.events('football_ncaaf'),I,'2026-12-31T00:30Z'),o=await c.odds('football_ncaaf',x.id,true),l=PL.props(o,id,x.commence_time,'t');
  console.log('ours',d.props[id].at,JSON.stringify(cnt(d.props[id].list)),'\nPropLine',JSON.stringify(cnt(l)));compare(d.props[id].list,l);console.log('our lines',d.oddsAt,JSON.stringify(d.games[id]),'\nPropLine ',JSON.stringify(PL.lines(o,I)))})().catch(e=>console.log('failed',String(e.message).replace(K||'\0','***')));
