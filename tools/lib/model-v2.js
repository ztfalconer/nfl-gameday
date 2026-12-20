/* Model V2 (runs in the GitHub job, never on the TV).
   Team: weighted ridge regression of points, plays and pass share on offense/defense team effects plus
         home field, with exponential recency weights across seasons (no separate "form" bonus, so no double counting).
   Player: workload share x efficiency.
     opportunities ~ negative binomial around (projected team volume x recency-weighted share)
     receptions | targets ~ binomial(catch rate);  completions | attempts ~ binomial(completion rate)
     yards | opportunities ~ normal(opps x yards-per-opp x opponent factor, sqrt(opps) x sigma)
     touchdowns ~ Poisson(opps x shrunk TD rate x team scoring factor)
   All dispersions and per-opportunity sigmas are estimated from prior data at fit time.
   Players are projected only from games in which they appear in the box score (absence is not a zero). */
const Phi=z=>{const t=1/(1+0.2316419*Math.abs(z)),d=0.3989423*Math.exp(-z*z/2);const p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const DEFAULT={teamHLweeks:12,ridge:6,seasonGap:6,playerHL:{rush:5,rec:5,pass:5},effK:{rush:60,rec:40,pass:120},hfaFallback:1.6,sdMargin:13.5,sdTotal:10.5,
  lgHLweeks:null,   // league efficiency recency half-life in weeks (null = equal weight over the last ~2 seasons)
  effHLmult:3,      // player efficiency half-life = share half-life x this
  disp:{rush:6,rec:5,pass:25}}; // negative-binomial size for carries / targets / pass attempts (tuned by the backtest)

/* global week index so recency counts across seasons; the offseason adds seasonGap weeks */
const gweek=(r,gap)=>(r.season-2000)*(22+gap)+(r.stype===3?18+r.week:r.week);

/* weighted ridge: y = mu + a[team] + b[opp] + hfa*h (+ beta*x), penalty on a and b only */
function ridgeFit(rows,teams,lambda,withX){
  const T=teams.length, idx=Object.fromEntries(teams.map((t,i)=>[t,i]));
  const P=2*T+2+(withX?1:0); // a(T) b(T) mu hfa [beta]
  const A=Array.from({length:P},()=>new Float64Array(P)), v=new Float64Array(P);
  for(const r of rows){
    const x=new Map();x.set(idx[r.team],1);x.set(T+idx[r.opp],1);x.set(2*T,1);x.set(2*T+1,r.h);if(withX)x.set(2*T+2,r.x);
    for(const [i,xi] of x){v[i]+=r.w*xi*r.y;for(const [j,xj] of x)A[i][j]+=r.w*xi*xj}
  }
  for(let i=0;i<2*T;i++)A[i][i]+=lambda;
  A[2*T+1][2*T+1]+=1e-6;if(withX)A[2*T+2][2*T+2]+=1e-6;
  const s=solve(A,v); if(!s)return null;
  return {a:t=>s[idx[t]]??0,b:t=>s[T+idx[t]]??0,mu:s[2*T],hfa:s[2*T+1],beta:withX?s[2*T+2]:0};
}
function solve(A,b){ // Gaussian elimination with partial pivoting
  const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
    if(Math.abs(M[p][c])<1e-12)return null;[M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/M[c][c];if(f)for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}
  return M.map((r,i)=>r[n]/r[i]);
}
/* negative binomial pmf array 0..max with mean m and dispersion r (variance m + m^2/r) */
function nbPmf(m,r,max){
  max=Math.min(Math.max(1,max|0),400); const out=new Float64Array(max+1); if(!(m>1e-9)){out[0]=1;return out}
  const p=r/(r+m); let pr=Math.pow(p,r); out[0]=pr;
  for(let k=1;k<=max;k++){pr*= (k-1+r)/k*(1-p);out[k]=pr}
  return out;
}
function binomPmf(n,p){const out=new Float64Array(n+1);let c=Math.pow(1-p,n);out[0]=c;for(let k=1;k<=n;k++){c*=(n-k+1)/k*p/(1-p||1e-12);out[k]=c}return out}

function fit(prior,ctx,cfg){
  cfg={...DEFAULT,...(cfg||{})};
  const now=gweek({season:ctx.season,stype:2,week:ctx.week},cfg.seasonGap);
  const reg=prior.filter(r=>(r.stype===2||r.stype===3)&&!/^(AFC|NFC)$/.test(r.abbr)); // all-star games excluded
  const teams=[...new Set(reg.filter(r=>r.season>=ctx.season-1).map(r=>r.abbr))];
  const wOf=r=>Math.pow(0.5,(now-gweek(r,cfg.seasonGap))/cfg.teamHLweeks);
  const H=r=>r.neutral?0:(r.home?0.5:-0.5);
  const rows=k=>reg.filter(r=>teams.includes(r.abbr)&&teams.includes(r.opp)&&r.t&&r.t[k]!=null);
  // points
  const pts=ridgeFit(reg.filter(r=>teams.includes(r.abbr)&&teams.includes(r.opp)&&r.pf!=null).map(r=>({team:r.abbr,opp:r.opp,h:H(r),y:r.pf,w:wOf(r)})),teams,cfg.ridge);
  // offensive plays (pace) and pass share (with game-script term on final margin)
  const plays=ridgeFit(rows('plays').map(r=>({team:r.abbr,opp:r.opp,h:H(r),y:r.t.plays,w:wOf(r)})),teams,cfg.ridge);
  const pr=ridgeFit(rows('passAtt').filter(r=>r.t.rushAtt!=null&&(r.t.passAtt+r.t.rushAtt)>0).map(r=>({team:r.abbr,opp:r.opp,h:H(r),y:r.t.passAtt/(r.t.passAtt+r.t.rushAtt),x:r.pf-r.pa,w:wOf(r)})),teams,cfg.ridge*0.7,true);
  const lgPlaysShare=(()=>{let a=0,b=0;for(const r of reg.slice(-544))if(r.t?.plays){a+=r.t.passAtt+r.t.rushAtt;b+=r.t.plays}return b?a/b:0.94})();
  const hfa=pts&&isFinite(pts.hfa)&&reg.length>200?pts.hfa:cfg.hfaFallback;

  // player index: appearances in prior games (any team), newest last
  const byPlayer=new Map();
  for(const r of reg){for(const [pid,p] of Object.entries(r.players||{})){let L=byPlayer.get(pid);if(!L)byPlayer.set(pid,L=[]);L.push({r,p})}}
  // league efficiencies and dispersion, from the most recent ~2 seasons of prior data
  const recent=reg.filter(r=>r.season>=ctx.season-2);
  const lg={ypc:0,ypt:0,cr:0,cmp:0,ypcmp:0,tdc:0,tdt:0,tdp:0};
  {let car=0,ry=0,tgt=0,rec=0,ryd=0,att=0,cmp=0,py=0,tdc=0,tdt=0,ptd=0;
   const lw=r=>cfg.lgHLweeks?Math.pow(0.5,(now-gweek(r,cfg.seasonGap))/cfg.lgHLweeks):1;
   for(const r of recent){const w=lw(r);for(const p of Object.values(r.players||{})){if(p.rush){car+=w*(p.rush.car||0);ry+=w*(p.rush.yds||0);tdc+=w*(p.rush.td||0)}if(p.rec){tgt+=w*(p.rec.tgt||0);rec+=w*(p.rec.rec||0);ryd+=w*(p.rec.yds||0);tdt+=w*(p.rec.td||0)}if(p.pass){att+=w*(p.pass.a||0);cmp+=w*(p.pass.c||0);py+=w*(p.pass.yds||0);ptd+=w*(p.pass.td||0)}}}
   Object.assign(lg,{ypc:ry/car,ypt:ryd/tgt,cr:rec/tgt,ypr:ryd/rec,cmp:cmp/att,ypcmp:py/cmp,tdc:tdc/car,tdt:tdt/tgt,tdp:ptd/att})}
  // per-opportunity yardage spread and count dispersion (method of moments on recent player-games)
  const mom=(get)=>{let s=0,n=0,m1=0;for(const r of recent)for(const p of Object.values(r.players||{})){const o=get(p);if(o&&o[0]>0){s+=(o[1]-o[0]*o[2])**2/o[0];n++}}return n?Math.sqrt(s/n):8};
  const sig={rush:mom(p=>p.rush&&[p.rush.car,p.rush.yds,lg.ypc]),rec:mom(p=>p.rec&&p.rec.rec>0&&[p.rec.rec,p.rec.yds,lg.ypr]),pass:mom(p=>p.pass&&p.pass.c>0&&[p.pass.c,p.pass.yds,lg.ypcmp])};
  const disp={...DEFAULT.disp,...(cfg.disp||{})};
  /* how much a player's share of team carries/targets swings from game to game beyond binomial noise,
     estimated from recent player-games (method of moments) -> Dirichlet concentration for the simulator */
  const concOf=(get,teamGet)=>{const by=new Map();
    for(const r of recent){const T=teamGet(r);if(!(T>0))continue;for(const [pid,p] of Object.entries(r.players||{})){const x=get(p);if(x==null)continue;let L=by.get(pid);if(!L)by.set(pid,L=[]);L.push([x,T])}}
    let num=0,den=0;
    for(const L of by.values()){if(L.length<6)continue;const s=L.reduce((a,[x,T])=>a+x,0)/L.reduce((a,[x,T])=>a+T,0);if(s<0.05)continue;
      for(const [x,T] of L){const ex=(x/T-s)**2-s*(1-s)/T;num+=s*(1-s);den+=ex}}
    const c=den>0?num/den-1:60;return Math.max(3,Math.min(200,c))};
  const conc={tgt:concOf(p=>p.rec?.tgt,r=>r.t?.passAtt),car:concOf(p=>p.rush?.car,r=>r.t?.rushAtt)};
  // opponent factors: recency-weighted yards per carry / per target allowed, shrunk to league
  const oppF={};
  // league baselines on the same footing as the opponent data: team box scores (net passing yards, after sacks),
  // so an average defense has factor 1.0 (previously gross QB yards were compared with net yards allowed, about 7% low)
  const lgT=(()=>{let py=0,pa=0,ry=0,ra=0;for(const r of recent){const w=cfg.lgHLweeks?Math.pow(0.5,(now-gweek(r,cfg.seasonGap))/cfg.lgHLweeks):1;if(r.t?.passAtt>0){py+=w*(r.t.passYds||0);pa+=w*r.t.passAtt}if(r.t?.rushAtt>0){ry+=w*(r.t.rushYds||0);ra+=w*r.t.rushAtt}}return {ypa:pa?py/pa:lg.ypcmp*lg.cmp,ypc:ra?ry/ra:lg.ypc}})();
  const lgYpa=lgT.ypa;
  for(const t of teams){let c=0,y=0,g=0,gy=0;for(const r of reg)if(r.opp===t&&r.t){const w=wOf(r);c+=w*(r.t.rushAtt||0);y+=w*(r.t.rushYds||0);g+=w*(r.t.passAtt||0);gy+=w*(r.t.passYds||0)}
    oppF[t]={rush:((y+150*lgT.ypc)/(c+150))/lgT.ypc,pass:((gy+250*lgYpa)/(g+250))/lgYpa}}
  // [test] opponent touchdown factors and team TD rates; used only when cfg.td is set (live config does not set it)
  const tdF={};const lgTD=(()=>{let rt=0,ra=0,pt=0,pa=0;for(const r of recent){if(!r.t)continue;let a=0,b=0;for(const p of Object.values(r.players||{})){a+=p.rush?.td||0;b+=p.rec?.td||0}rt+=a;pt+=b;ra+=r.t.rushAtt||0;pa+=r.t.passAtt||0}return {rush:ra?rt/ra:0.03,rec:pa?pt/pa:0.04}})();
  if(cfg.td){const K=cfg.td.oppK||400;for(const t of teams){let ra=0,rt=0,pa=0,pt=0;for(const r of reg)if(r.opp===t&&r.t){const w=wOf(r);let a=0,b=0;for(const p of Object.values(r.players||{})){a+=p.rush?.td||0;b+=p.rec?.td||0}ra+=w*(r.t.rushAtt||0);rt+=w*a;pa+=w*(r.t.passAtt||0);pt+=w*b}
    tdF[t]={rush:((rt+K*lgTD.rush)/(ra+K))/lgTD.rush,rec:((pt+K*lgTD.rec)/(pa+K))/lgTD.rec}}}
  const teamAvgPts={};for(const t of teams){let s=0,w=0;for(const r of reg)if(r.abbr===t&&r.season===ctx.season){s+=r.pf;w++}teamAvgPts[t]=w?s/w:null}

  function teamProj(t,o,h,expMargin){
    const p=pts?pts.mu+pts.a(t)+pts.b(o)+pts.hfa*h:22;
    const pl=plays?plays.mu+plays.a(t)+plays.b(o)+plays.hfa*h:62;
    const share=pr?Math.min(0.75,Math.max(0.35,pr.mu+pr.a(t)+pr.b(o)+pr.hfa*h+pr.beta*expMargin)):0.57;
    const att=pl*lgPlaysShare; return {pts:p,plays:pl,passAtt:att*share,rushAtt:att*(1-share)};
  }
  const resid={margin:null,total:null}; // empirical residual samples (set by the backtest from tuning seasons)
  const probGT=(mean,line,which,sd)=>{ // P(X > line) using empirical residuals when available, else normal
    const R=resid[which]; if(R&&R.length>200){let c=0;for(const e of R)if(mean+e>line)c++;return c/R.length}
    return 1-Phi((line-mean)/sd)};
  function game(away,home){
    const h=home.neutral?0:0.5;
    if(!teams.includes(away.abbr)||!teams.includes(home.abbr))return null;
    const p0h=pts.mu+pts.a(home.abbr)+pts.b(away.abbr)+pts.hfa*h, p0a=pts.mu+pts.a(away.abbr)+pts.b(home.abbr)-pts.hfa*h;
    const margin=p0h-p0a,total=p0h+p0a;
    return {home:p0h,away:p0a,margin,total,hfa,
      pHome:probGT(margin,0,'margin',cfg.sdMargin),
      pCover:line=>probGT(margin,-line,'margin',cfg.sdMargin), // home margin > -line
      pOver:ou=>probGT(total,ou,'total',cfg.sdTotal),
      volume:{home:teamProj(home.abbr,away.abbr,h,margin),away:teamProj(away.abbr,home.abbr,-h,-margin)}};
  }
  // recency-weighted ratio of sums over a player's prior games with this team (share) or any team (efficiency)
  function hist(pid,team){
    const L=byPlayer.get(pid)||[]; if(!L.length)return null;
    const same=L.filter(x=>x.r.abbr===team);
    return {all:L,same:same.length?same:L,changedTeam:same.length<L.length&&same.length<3};
  }
  function wsum(list,hl,f){let s=0,n=list.length;list.forEach((x,i)=>{const w=Math.pow(0.5,(n-1-i)/hl);const v=f(x);if(isFinite(v))s+=w*v});return s}
  // workload share as a ratio of recency-weighted sums; null when the team totals are missing (never a guess)
  function share_(S,hl,num,den){const d=wsum(S.filter(x=>isFinite(den(x))&&den(x)>0),hl,den);if(d<=0)return null;const v=wsum(S.filter(x=>isFinite(den(x))&&den(x)>0),hl,num)/d;return v>=0&&v<=1?v:null}
  const okVol=v=>v&&isFinite(v.passAtt)&&isFinite(v.rushAtt)&&v.passAtt>0&&v.rushAtt>0;

  function player(rec,pid,cat,k,ov){
    ov=ov||{};
    const h=hist(pid,rec.abbr); if(!h)return null;
    const S=h.same.filter(x=>x.p[cat]||cat!=='pass'&&(x.p.rush||x.p.rec)); if(S.length<3)return null;
    const g=game(rec.home?{abbr:rec.opp,neutral:rec.neutral}:{abbr:rec.abbr,neutral:rec.neutral},rec.home?{abbr:rec.abbr,neutral:rec.neutral}:{abbr:rec.opp,neutral:rec.neutral});
    if(!g)return null;
    const vol0=rec.home?g.volume.home:g.volume.away, vm=ov.volMult||1, vol={...vol0,passAtt:(ov.vol?.passAtt??vol0.passAtt)*vm,rushAtt:(ov.vol?.rushAtt??vol0.rushAtt)*vm}, hl=cfg.playerHL[cat], hlE=hl*(cfg.effHLmult||3);
    const OF=k2=>ov.oppNeutral?1:(oppF[rec.opp]?.[k2]||1), SM=x=>x==null?x:Math.min(1,x*(ov.shareMult||1));
    const quality=[];if(S.length<6)quality.push('small sample');if(h.changedTeam)quality.push('new team');
    if(cat==='rush'){
      const share=SM(ov.share??share_(S,hl,x=>x.p.rush?.car||0,x=>x.r.t?.rushAtt)); if(share==null||!okVol(vol))return null;
      const A=h.all.filter(x=>x.p.rush);const car=wsum(A,hlE,x=>x.p.rush.car||0),yds=wsum(A,hlE,x=>x.p.rush.yds||0);
      const ypc=(ov.effLeague?lg.ypc:(yds+cfg.effK.rush*lg.ypc)/(car+cfg.effK.rush))*OF('rush');
      const mC=vol.rushAtt*share;
      if(k==='car')return countDist(mC,disp.rush,quality);
      return Object.assign(yardsDist(nbPmf(mC,disp.rush,Math.max(40,Math.ceil(mC*4))),ypc,sig.rush,quality,true),{oppMean:mC,oppKind:'rush'});
    }
    if(cat==='rec'){
      const share=SM(ov.share??share_(S,hl,x=>x.p.rec?.tgt||0,x=>x.r.t?.passAtt)); if(share==null||!okVol(vol))return null;
      const A=h.all.filter(x=>x.p.rec);const tg=wsum(A,hlE,x=>x.p.rec.tgt||0),rc=wsum(A,hlE,x=>x.p.rec.rec||0),yd=wsum(A,hlE,x=>x.p.rec.yds||0);
      const cr=ov.effLeague?lg.cr:Math.min(0.95,(rc+cfg.effK.rec*lg.cr)/(tg+cfg.effK.rec)), ypr=(ov.effLeague?lg.ypr:(yd+cfg.effK.rec*lg.cr*lg.ypr)/(rc+cfg.effK.rec*lg.cr))*OF('pass');
      const mT=vol.passAtt*share, tPmf=nbPmf(mT,disp.rec,Math.max(30,Math.ceil(mT*4)));
      const rPmf=mixBinom(tPmf,cr);
      if(k==='rec')return Object.assign(countFromPmf(rPmf,quality),{oppMean:mT,oppKind:'rec'});
      return Object.assign(yardsDist(rPmf,ypr,sig.rec,quality,false),{oppMean:mT,oppKind:'rec'});
    }
    if(cat==='pass'){
      const share=SM(ov.share??share_(S,hl,x=>x.p.pass?.a||0,x=>x.r.t?.passAtt)); if(share==null||share<0.5||!okVol(vol))return null;
      const A=h.all.filter(x=>x.p.pass);const at=wsum(A,hlE,x=>x.p.pass.a||0),cm=wsum(A,hlE,x=>x.p.pass.c||0),yd=wsum(A,hlE,x=>x.p.pass.yds||0);
      const cr=ov.effLeague?lg.cmp:(cm+cfg.effK.pass*lg.cmp)/(at+cfg.effK.pass), ypc=(ov.effLeague?lg.ypcmp:(yd+cfg.effK.pass*lg.cmp*lg.ypcmp)/(cm+cfg.effK.pass*lg.cmp))*OF('pass');
      const aPmf=nbPmf(vol.passAtt*share,disp.pass,90), cPmf=mixBinom(aPmf,cr);
      const d=Object.assign(yardsDist(cPmf,ypc,sig.pass,quality,false),{oppMean:vol.passAtt*share,oppKind:'pass'});
      // optional Platt recalibration of passing probabilities (fitted on tuning seasons by the backtest)
      const c=cfg.calib?.pass; if(c){const raw=d.pAtLeast;d.pAtLeast=t=>{const q=Math.min(1-1e-6,Math.max(1e-6,raw(t)));return 1/(1+Math.exp(-(c.a+c.b*Math.log(q/(1-q)))))};d.pAtLeastRaw=raw}
      return d;
    }
    return null;
  }
  function playerTD(rec,pid){
    const h=hist(pid,rec.abbr); if(!h)return null;
    const S=h.same.filter(x=>x.p.rush||x.p.rec); if(S.length<3)return null;
    const away=rec.home?{abbr:rec.opp}:{abbr:rec.abbr}, home=rec.home?{abbr:rec.abbr}:{abbr:rec.opp};
    const g=game({...away,neutral:rec.neutral},{...home,neutral:rec.neutral}); if(!g)return null;
    const vol=rec.home?g.volume.home:g.volume.away, hl=cfg.playerHL.rush;
    if(!okVol(vol))return null;
    const cs0=share_(S,hl,x=>x.p.rush?.car||0,x=>x.r.t?.rushAtt), ts0=share_(S,hl,x=>x.p.rec?.tgt||0,x=>x.r.t?.passAtt);
    if(cs0==null&&ts0==null)return null; const cs=cs0||0, ts=ts0||0;
    const E=hl*(cfg.effHLmult||3), A=h.all;const car=wsum(A,E,x=>x.p.rush?.car||0),tdc=wsum(A,E,x=>x.p.rush?.td||0),tg=wsum(A,E,x=>x.p.rec?.tgt||0),tdt=wsum(A,E,x=>x.p.rec?.td||0);
    const rC=(tdc+60*lg.tdc)/(car+60), rT=(tdt+40*lg.tdt)/(tg+40);
    const teamPts=rec.home?g.home:g.away, avg=teamAvgPts[rec.abbr]||teamPts;
    const T=cfg.td;
    if(!T)return 1-Math.exp(-(vol.rushAtt*cs*rC+vol.passAtt*ts*rT)*Math.max(0.6,Math.min(1.5,teamPts/avg)));
    // [test variants] opponent TD factor, TD-role share, sportsbook implied team total
    let lr=vol.rushAtt*cs*rC, lt=vol.passAtt*ts*rT;
    if(T.share){const K=T.share, hl2=hl*(cfg.effHLmult||3);
      const ptR=wsum(S,hl2,x=>x.p.rush?.td||0), ptT=wsum(S,hl2,x=>x.p.rec?.td||0);
      const tmR=wsum(S,hl2,x=>Object.values(x.r.players||{}).reduce((a,q)=>a+(q.rush?.td||0),0)), tmT=wsum(S,hl2,x=>Object.values(x.r.players||{}).reduce((a,q)=>a+(q.rec?.td||0),0));
      const shR=(ptR+K*cs)/(tmR+K), shT=(ptT+K*ts)/(tmT+K);
      lr=vol.rushAtt*lgTD.rush*shR; lt=vol.passAtt*lgTD.rec*shT}
    if(T.opp){const f=tdF[rec.opp]||{rush:1,rec:1};lr*=f.rush;lt*=f.rec}
    const tp=T.implied&&rec.implied!=null?rec.implied:teamPts;
    const lam=(lr+lt)*Math.max(0.5,Math.min(1.8,tp/avg));
    return 1-Math.exp(-lam);
  }
  /* parameters the joint simulator needs, computed exactly as in player()/playerTD() */
  function playerParams(rec,pid){
    const h=hist(pid,rec.abbr); if(!h)return null;
    const S=h.same.filter(x=>x.p.rush||x.p.rec||x.p.pass); if(S.length<3)return null;
    const A=h.all;
    const carS=share_(S,cfg.playerHL.rush,x=>x.p.rush?.car||0,x=>x.r.t?.rushAtt)||0;
    const tgtS=share_(S,cfg.playerHL.rec,x=>x.p.rec?.tgt||0,x=>x.r.t?.passAtt)||0;
    const attS=share_(S,cfg.playerHL.pass,x=>x.p.pass?.a||0,x=>x.r.t?.passAtt)||0;
    const hlE=k=>cfg.playerHL[k]*(cfg.effHLmult||3);
    const car=wsum(A,hlE('rush'),x=>x.p.rush?.car||0),ry=wsum(A,hlE('rush'),x=>x.p.rush?.yds||0),tdc=wsum(A,hlE('rush'),x=>x.p.rush?.td||0);
    const tg=wsum(A,hlE('rec'),x=>x.p.rec?.tgt||0),rc=wsum(A,hlE('rec'),x=>x.p.rec?.rec||0),yd=wsum(A,hlE('rec'),x=>x.p.rec?.yds||0),tdt=wsum(A,hlE('rec'),x=>x.p.rec?.td||0);
    const of=oppF[rec.opp]||{rush:1,pass:1};
    return {pid,games:S.length,carS,tgtS,attS,
      ypc:((ry+cfg.effK.rush*lg.ypc)/(car+cfg.effK.rush))*of.rush,
      cr:Math.min(0.95,(rc+cfg.effK.rec*lg.cr)/(tg+cfg.effK.rec)),
      ypr:((yd+cfg.effK.rec*lg.cr*lg.ypr)/(rc+cfg.effK.rec*lg.cr))*of.pass,
      tdC:(tdc+60*lg.tdc)/(car+60),tdT:(tdt+40*lg.tdt)/(tg+40)};
  }
  /* plain numbers behind a projection, for the "Why this projection?" screen */
  function context(rec,pid,cat){
    const h=hist(pid,rec.abbr); if(!h)return null;
    const den=cat==='rush'?'rushAtt':'passAtt', num=x=>cat==='rush'?x.p.rush?.car:cat==='rec'?x.p.rec?.tgt:x.p.pass?.a;
    const S=h.same.filter(x=>x.r.t?.[den]>0&&num(x)!=null&&x.r.season===ctx.season);
    if(!S.length)return null;
    const seasonShare=S.reduce((a,x)=>a+num(x),0)/S.reduce((a,x)=>a+x.r.t[den],0);
    const recentShare=share_(h.same.filter(x=>x.r.t?.[den]>0),cfg.playerHL[cat],x=>num(x)||0,x=>x.r.t[den]);
    const opps=S.map(num), m=opps.reduce((a,b)=>a+b,0)/opps.length, cv=m>0?Math.sqrt(opps.reduce((a,b)=>a+(b-m)**2,0)/opps.length)/m:0;
    const teamGames=reg.filter(r=>r.abbr===rec.abbr&&r.season===ctx.season&&r.t?.[den]!=null);
    const teamAvg=teamGames.length?teamGames.reduce((a,r)=>a+r.t[den],0)/teamGames.length:null;
    return {seasonShare,recentShare,games:S.length,cv,teamAvg,oppFactor:oppF[rec.opp]?.[cat==='rush'?'rush':'pass']||1};
  }
  return {cfg,hfa,game,player,playerTD,playerParams,context,resid,lg,sig,disp,conc,teams,teamAvgPts};
}
/* mixture over a count distribution of binomial(successes | trials, p) */
function mixBinom(nPmf,p){
  const out=new Float64Array(nPmf.length);
  for(let n=0;n<nPmf.length;n++){if(nPmf[n]<1e-10)continue;const b=binomPmf(n,p);for(let k=0;k<=n;k++)out[k]+=nPmf[n]*b[k]}
  return out;
}
function countFromPmf(pmf,quality){
  let mean=0,m2=0;for(let k=0;k<pmf.length;k++){mean+=k*pmf[k];m2+=k*k*pmf[k]}
  const cdf=[];let c=0;for(let k=0;k<pmf.length;k++){c+=pmf[k];cdf.push(c)}
  const q=x=>cdf.findIndex(v=>v>=x);
  return {mean,sd:Math.sqrt(Math.max(0,m2-mean*mean)),median:q(0.5),p10:q(0.1),p25:q(0.25),p75:q(0.75),p90:q(0.9),quality,
    pAtLeast:t=>{let s=0;for(let k=Math.max(0,Math.ceil(t));k<pmf.length;k++)s+=pmf[k];return s}};
}
function countDist(m,r,quality){return countFromPmf(nbPmf(m,r,Math.max(40,Math.ceil(m*4))),quality)}
/* yards = sum over opportunities; zero opportunities = exactly 0 yards; rushing can be negative */
function yardsDist(oPmf,perOpp,sigma,quality,allowNeg){
  let mean=0,m2=0;
  for(let n=0;n<oPmf.length;n++){if(!oPmf[n])continue;const mu=n*perOpp,v=n*sigma*sigma;mean+=oPmf[n]*mu;m2+=oPmf[n]*(v+mu*mu)}
  const pAtLeast=t=>{let s=0;for(let n=0;n<oPmf.length;n++){if(oPmf[n]<1e-10)continue;
      if(n===0){s+=oPmf[0]*(0>=t?1:0);continue}
      const mu=n*perOpp,sd=Math.sqrt(n)*sigma; s+=oPmf[n]*(1-Phi((t-0.5-mu)/sd))}
    return s};
  const sd=Math.sqrt(Math.max(0,m2-mean*mean));
  const qt=p=>{let lo=allowNeg?-50:0,hi=mean+6*sd+50;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(1-pAtLeast(mid+0.5)>=p)hi=mid;else lo=mid}return Math.round(hi)};
  return {mean,sd,quality,pAtLeast,get median(){return qt(0.5)},get p10(){return qt(0.1)},get p25(){return qt(0.25)},get p75(){return qt(0.75)},get p90(){return qt(0.9)}};
}
module.exports={fit,DEFAULT,ridgeFit,nbPmf,binomPmf,mixBinom,yardsDist,countFromPmf,gweek};
