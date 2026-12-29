/* One-off check of PropLine (free, 1,000 requests a day) against the prices already saved from The Odds API. node tools/propline-check.js cfb.json nfl-odds.jsonl  env PROPLINE_KEY */
const fs=require('fs'),P=require('../app/src/main/assets/preview-core.js'),OH=require('./lib/odds-history.js'),K=(process.env.PROPLINE_KEY||'').trim(),B='https://api.prop-line.com/v1';
const J=async p=>{await new Promise(r=>setTimeout(r,350));const r=await fetch(B+p,{headers:{'X-API-Key':K}});if(!r.ok)throw new Error(r.status+' '+p+' '+(await r.text()).slice(0,200));J.h=Object.fromEntries([...r.headers].filter(([k])=>/limit|quota|remain/i.test(k)));return r.json()};
const M='player_pass_yds,player_rush_yds,player_reception_yds,player_receptions,player_anytime_td',main=b=>/^(draftkings|fanduel)$/.test(b.key);
const cnt=l=>{const c={};l.forEach(x=>['dk','fd'].forEach(b=>x[b]&&(c[b+' '+x.m]=(c[b+' '+x.m]||0)+1)));return c};
function compare(ours,theirs){for(const b of ['dk','fd']){let n=0,line=0,price=0,only=0;const off=[];const T=new Map(theirs.map(x=>[P.person(x.p)+x.m,x]));
  for(const x of ours){if(!x[b])continue;const y=T.get(P.person(x.p)+x.m)?.[b];if(!y){only++;continue}n++;const same=x[b][0]===y[0];if(same)line++;if(same&&x[b][1]===y[1])price++;else off.push(`${x.p} ${x.m} ${x[b]} vs ${y}`)}
  console.log(' ',b,'in both',n,'same line',line,'same line+price',price,'missing at PropLine',only,'| differ:',off.slice(0,12).join(' ; '))}}
(async()=>{console.log('key set',!!K);const cfb=JSON.parse(fs.readFileSync(process.argv[2])),led=fs.readFileSync(process.argv[3],'utf8').trim().split('\n').map(JSON.parse),nfl=P.archive(led.filter(r=>new Date(r.ko)>Date.now()-6e8));
  console.log('sports',(await J('/sports')).filter(s=>/football|basketball/.test(s.key)).map(s=>s.key+':'+s.active).join(' '));
  for(const s of ['football_ncaaf','football_nfl','basketball_ncaab'])try{
    const ev=(await J(`/sports/${s}/events`)).filter(e=>new Date(e.commence_time)>Date.now()).sort((a,b)=>a.commence_time<b.commence_time?-1:1);console.log('\n##',s,'upcoming',ev.length);
    const pick=s==='basketball_ncaab'?ev.slice(0,8):s==='football_nfl'?ev.slice(0,2):ev.filter(e=>/Miami|Georgia|Notre Dame|Texas Long|Wake/.test(e.home_team+e.away_team)).slice(0,6);
    for(const e of pick){const l=await J(`/sports/${s}/events/${e.id}/odds`);const bk=(l.bookmakers||[]).filter(main);
      console.log('\n'+e.away_team,'@',e.home_team,e.commence_time,'| books',(l.bookmakers||[]).map(b=>b.key).join(','));
      for(const b of bk){if(!J.m){J.m=1;console.log('  market shape',JSON.stringify(b.markets.slice(0,5)).slice(0,1500))}}
      for(const b of bk)console.log('  lines',b.key,b.last_update||'',b.markets.filter(m=>['h2h','spreads','totals'].includes(m.key)&&(!m.period||/full|game/i.test(m.period))).map(m=>m.key+' '+m.outcomes.slice(0,2).map(o=>`${o.name} ${o.point??''} ${o.price}`).join(' / ')).slice(0,3).join(' | '));
      if(s!=='basketball_ncaab'){const p=await J(`/sports/${s}/events/${e.id}/odds?markets=${M}&bookmakers=draftkings,fanduel`);if(!J.shown){J.shown=1;console.log('  sample',JSON.stringify(p).slice(0,700))}
        const list=P.propList(OH.propRows('x',e.commence_time,{...p,bookmakers:(p.bookmakers||[]).filter(main)},new Date().toISOString()));console.log('  props',JSON.stringify(cnt(list)));
        if(s==='football_ncaaf'){const g=/Miami (H|FL)/.test(e.home_team+e.away_team)&&cfb.props?.['401874299'];if(g){console.log('  ours',g.at,JSON.stringify(cnt(g.list)));compare(g.list,list);console.log('  our lines',cfb.oddsAt,JSON.stringify(cfb.games['401874299']))}}
        else{const id=Object.keys(nfl.props).find(k=>nfl.props[k].list.filter(x=>list.some(y=>P.person(y.p)===P.person(x.p))).length>8&&led.some(r=>r.gid===k&&Math.abs(new Date(r.ko)-new Date(e.commence_time))<36e5));if(id){console.log('  ours',nfl.props[id].at);compare(nfl.props[id].list,list)}}}}
  }catch(err){console.log(s,String(err.message).replace(K||'\0','***'))}
  console.log('\nquota',JSON.stringify(J.h))})().catch(e=>{console.log('failed',String(e.message).replace(K||'\0','***'))});
