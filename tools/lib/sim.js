/* Joint game simulation (Model V2). Every simulated game shares one draw of the game script:
   - margin/total/attempt errors are resampled together from one real past game's V2 errors (no invented correlations)
   - team pass and rush attempts come from that draw; players split them by Dirichlet-perturbed shares
     (so player carries/targets never exceed the team's), receptions <= targets
   - QB passing yards = the sum of his team's simulated receiving yards
   - offensive touchdowns follow from simulated team points and are handed to players by TD propensity
   Reproducible: seeded from the game id. */
const mulberry=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const seedOf=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
function normal(rnd){let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function gamma(rnd,k){ // Marsaglia-Tsang
  if(k<1){return gamma(rnd,k+1)*Math.pow(rnd(),1/k)}
  const d=k-1/3,c=1/Math.sqrt(9*d);
  for(;;){let x,v;do{x=normal(rnd);v=1+c*x}while(v<=0);v=v*v*v;const u=rnd();if(u<1-0.0331*x*x*x*x||Math.log(u)<0.5*x*x+d*(1-v+Math.log(v)))return d*v}
}
function binom(rnd,n,p){if(n<=0||p<=0)return 0;if(p>=1)return n;if(n<60){let k=0;for(let i=0;i<n;i++)if(rnd()<p)k++;return k}
  const m=n*p,s=Math.sqrt(n*p*(1-p));return Math.max(0,Math.min(n,Math.round(m+s*normal(rnd))))}
function poisson(rnd,l){if(l<=0)return 0;const L=Math.exp(-l);let k=0,p=1;do{k++;p*=rnd()}while(p>L);return k-1}

/* players: [{pid, carS, tgtS, attS, ypc, cr, ypr, tdC, tdT}] per side; tuples: [[dMargin,dTotal,dPassH,dRushH,dPassA,dRushA],...] */
function simulateGame({fit,gameId,home,away,neutral,players,tuples,n=25000,ptsPerTD=7.2,seed,center}){
  const rnd=mulberry(seed??seedOf(gameId));
  const g=fit.game({abbr:away,neutral},{abbr:home,neutral}); if(!g)return null;
  const lg=fit.lg, sig=fit.sig;
  const sides={home:{abbr:home,vol:g.volume.home,players:players.home||[]},away:{abbr:away,vol:g.volume.away,players:players.away||[]}};
  const out={n,gameId,margin:new Float32Array(n),total:new Float32Array(n),home:new Float32Array(n),away:new Float32Array(n),stats:{}};
  for(const s of Object.values(sides))for(const p of s.players)out.stats[p.pid]={team:s.abbr,car:new Uint8Array(n),rushYds:new Int16Array(n),tgt:new Uint8Array(n),rec:new Uint8Array(n),recYds:new Int16Array(n),passYds:new Int16Array(n),td:new Uint8Array(n)};
  const T=tuples&&tuples.length?tuples:null;
  for(let i=0;i<n;i++){
    const tu=T?T[Math.floor(rnd()*T.length)]:[normal(rnd)*fit.cfg.sdMargin,normal(rnd)*fit.cfg.sdTotal,0,0,0,0];
    const margin=(center?.margin??g.margin)+tu[0], total=(center?.total??g.total)+tu[1];  // centre = sportsbook line when given
    const hp=Math.max(0,(total+margin)/2), ap=Math.max(0,(total-margin)/2);
    out.margin[i]=hp-ap;out.total[i]=hp+ap;out.home[i]=hp;out.away[i]=ap;
    for(const [key,s,dP,dR,pts] of [['home',sides.home,tu[2],tu[3],hp],['away',sides.away,tu[4],tu[5],ap]]){
      const passAtt=Math.max(10,Math.round(s.vol.passAtt+dP)), rushAtt=Math.max(8,Math.round(s.vol.rushAtt+dR));
      // split team attempts among players (+ an "everyone else" share) with Dirichlet noise
      const split=(field,teamN,conc)=>{
        const ps=s.players.map(p=>p[field]); const rest=Math.max(0.02,1-ps.reduce((a,b)=>a+b,0));
        const w=[...ps,rest].map(x=>gamma(rnd,Math.max(0.05,x*conc))); const W=w.reduce((a,b)=>a+b,0)||1;
        let left=teamN, pleft=1; const res=[];
        for(let j=0;j<ps.length;j++){const pj=w[j]/W; const k=binom(rnd,left,Math.min(1,pj/Math.max(1e-9,pleft)));res.push(k);left-=k;pleft-=pj}
        return res;
      };
      const car=split('carS',rushAtt,fit.conc.car), tgt=split('tgtS',passAtt,fit.conc.tgt);
      let teamRecYds=0, otherTgt=passAtt-tgt.reduce((a,b)=>a+b,0);
      const tdWeights=[];
      s.players.forEach((p,j)=>{
        const st=out.stats[p.pid];
        const c=car[j], t=tgt[j], r=binom(rnd,t,p.cr);
        const ry=c?Math.round(c*p.ypc+Math.sqrt(c)*sig.rush*normal(rnd)):0;
        const yy=r?Math.max(0,Math.round(r*p.ypr+Math.sqrt(r)*sig.rec*normal(rnd))):0;
        st.car[i]=Math.min(255,c);st.rushYds[i]=ry;st.tgt[i]=Math.min(255,t);st.rec[i]=r;st.recYds[i]=yy;
        teamRecYds+=yy;
        tdWeights.push(c*p.tdC+t*p.tdT);
      });
      // targets to players not modeled individually still produce receiving yards for the QB
      const or=binom(rnd,otherTgt,lg.cr); teamRecYds+=or?Math.max(0,Math.round(or*lg.ypr+Math.sqrt(or)*sig.rec*normal(rnd))):0;
      const qb=s.players.find(p=>p.attS>=0.5);
      if(qb)out.stats[qb.pid].passYds[i]=teamRecYds; // passing yards reconcile with receiving yards
      // offensive touchdowns from simulated points; players get them in proportion to opportunity x TD rate
      const tds=poisson(rnd,Math.max(0,pts/ptsPerTD)*0.9);
      const otherW=Math.max(0.15,(rushAtt-car.reduce((a,b)=>a+b,0))*lg.tdc+otherTgt*lg.tdt);
      const Wt=tdWeights.reduce((a,b)=>a+b,0)+otherW;
      for(let k=0;k<tds;k++){let u=rnd()*Wt;for(let j=0;j<tdWeights.length;j++){u-=tdWeights[j];if(u<0){const st=out.stats[s.players[j].pid];st.td[i]=Math.min(255,st.td[i]+1);break}}}
    }
  }
  return out;
}
/* value of one leg in simulated game i (team perspective for margins) */
function legValue(sim,leg,i,homeAbbr){
  const r=leg.rule; if(!r)return null;
  if(r.stat==='total')return sim.total[i];
  if(r.stat==='win'||r.stat==='margin')return leg.team===homeAbbr?sim.margin[i]:-sim.margin[i];
  const st=sim.stats[leg.pid]; if(!st)return null;
  if(r.stat==='td')return st.td[i];
  return {'rush.yds':st.rushYds,'rec.yds':st.recYds,'rec.rec':st.rec,'pass.yds':st.passYds}[r.stat]?.[i]??null;
}
const hits=(v,r)=>v!=null&&(r.kind==='atLeast'?v>=r.line:r.kind==='over'?v>r.line:v<r.line);
/* probability that every leg wins, with a binomial standard error; legs that can push are treated as not winning */
function joint(sim,legs,homeAbbr){
  if(legs.some(l=>!l.rule||(l.pid&&!sim.stats[l.pid])))return null;
  let c=0;for(let i=0;i<sim.n;i++){let ok=true;for(const l of legs){if(!hits(legValue(sim,l,i,homeAbbr),l.rule)){ok=false;break}}if(ok)c++}
  const p=c/sim.n;return {p,se:Math.sqrt(Math.max(p*(1-p),1/sim.n)/sim.n),count:c,n:sim.n};
}
function summary(sim,leg,homeAbbr){
  const v=[];for(let i=0;i<sim.n;i++){const x=legValue(sim,leg,i,homeAbbr);if(x!=null)v.push(x)}
  if(!v.length)return null;v.sort((a,b)=>a-b);
  const q=p=>v[Math.min(v.length-1,Math.floor(p*v.length))], mean=v.reduce((a,b)=>a+b,0)/v.length;
  return {mean,median:q(0.5),sd:Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length),p10:q(0.1),p25:q(0.25),p75:q(0.75),p90:q(0.9),pWin:joint(sim,[leg],homeAbbr)?.p};
}
module.exports={simulateGame,joint,summary,legValue,mulberry,seedOf,gamma,binom,poisson};
