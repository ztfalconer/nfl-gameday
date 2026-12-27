/* Replays the frozen production player model week by week (only games before each week) and writes its full
   forecast distribution for every eligible player, so research models can be scored on identical observations.
   Read-only use of tools/lib. Usage: node research/prod_export.js <history-dir> <lines.json|-> <out.jsonl> [fromSeason] [toSeason] [season:week only] */
const fs=require('fs'),path=require('path');
const V2=require('../tools/lib/model-v2.js');
const [,,H,LINES,OUT,FROM='2022',TO='2099',ONLY]=process.argv;
const all=fs.readdirSync(path.join(H,'games')).filter(f=>/^\d{4}\.json$/.test(f)).sort().flatMap(f=>JSON.parse(fs.readFileSync(path.join(H,'games',f),'utf8')));
const cfg={...JSON.parse(fs.readFileSync(path.join(H,'backtest/validation.json'),'utf8')).v2config,td:{implied:1}};
const implied=LINES&&LINES!=='-'?JSON.parse(fs.readFileSync(LINES,'utf8')):{};
const G={y:Array.from({length:41},(_,i)=>i*5+1),p:Array.from({length:51},(_,i)=>i*10+1),r:Array.from({length:15},(_,i)=>i+1)};
const STATS=[['rush','yds','rush_yds',G.y],['rec','yds','rec_yds',G.y],['rec','rec','rec',G.r],['pass','yds','pass_yds',G.p]];
const w=fs.createWriteStream(OUT);let n=0;
for(const season of [...new Set(all.map(r=>r.season))].sort()){
  if(season<+FROM||season>+TO)continue;
  const S=all.filter(r=>r.season===season&&r.stype===2);
  for(const wk of [...new Set(S.map(r=>r.week))].sort((a,b)=>a-b)){
    if(wk<3||(ONLY&&ONLY!==season+':'+wk))continue;
    const games=S.filter(r=>r.week===wk),cut=Math.min(...games.map(r=>+new Date(r.date)));
    const prior=all.filter(r=>+new Date(r.date)<cut),fit=V2.fit(prior,{season,week:wk,cutoff:cut},cfg);
    for(const r of games){
      const mine=prior.filter(x=>x.abbr===r.abbr&&x.season===season).sort((a,b)=>new Date(a.date)-new Date(b.date));
      const ids=new Set(mine.slice(-2).flatMap(x=>Object.keys(x.players||{})));
      const rec={abbr:r.abbr,opp:r.opp,home:r.home,neutral:r.neutral,implied:implied[r.gid]?.[r.home?'home':'away']??null};
      for(const pid of ids){
        const gs=mine.filter(x=>x.players?.[pid]);if(!gs.length)continue;
        const act=r.players?.[pid];
        for(const [cat,k,name,grid] of STATS){
          const d=fit.player(rec,pid,cat,k);if(!d)continue;
          if(gs.filter(x=>x.players[pid]?.[cat]?.[k]!=null).length<3)continue;
          w.write(JSON.stringify({season,week:wk,gid:r.gid,team:r.abbr,pid,stat:name,mean:+d.mean.toFixed(3),opp:+(d.oppMean||0).toFixed(3),
            s:grid.map(t=>+d.pAtLeast(t).toFixed(4)),box:!!act,y:act?(act[cat]?.[k]??0):null})+'\n');n++;
        }
        const p=fit.playerTD(rec,pid);
        if(p!=null&&gs.length>=3){w.write(JSON.stringify({season,week:wk,gid:r.gid,team:r.abbr,pid,stat:'td',mean:+p.toFixed(4),s:[+p.toFixed(4)],box:!!act,y:act?((act.rush?.td||0)+(act.rec?.td||0)):null})+'\n');n++}
      }
    }
  }
  console.log(season,n);
}
w.end();
