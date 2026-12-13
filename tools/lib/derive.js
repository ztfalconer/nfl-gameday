/* Derived per-team game records for the V2 model, built only from fields present in ESPN summaries.
   Raw data is stored separately (history branch raw/); this file turns it into features.
   Participation: a player is "played" in a game only if he appears in that game's box score.
   Absence means no recorded participation (not a zero-stat game). */
const n=v=>{const x=parseFloat(v);return isFinite(x)?x:null};
const pair=v=>{const m=/^(\d+)\s*[\/-]\s*(\d+)$/.exec(String(v||''));return m?[+m[1],+m[2]]:[null,null]};
const mmss=v=>{const m=/^(\d+):(\d+)$/.exec(String(v||''));return m?(+m[1])*60+(+m[2]):null};

function teamStats(t){
  const g=k=>t?.statistics?.find(s=>s.name===k)?.displayValue;
  const cmp=pair(g('completionAttempts')), sk=pair(g('sacksYardsLost')), d3=pair(g('thirdDownEff')), d4=pair(g('fourthDownEff')), rz=pair(g('redZoneAttempts')), pen=pair(g('totalPenaltiesYards'));
  return {plays:n(g('totalOffensivePlays')),yds:n(g('totalYards')),passYds:n(g('netPassingYards')),passCmp:cmp[0],passAtt:cmp[1],
    rushAtt:n(g('rushingAttempts')),rushYds:n(g('rushingYards')),sacks:sk[0],sackYds:sk[1],to:n(g('turnovers')),int:n(g('interceptions')),fumLost:n(g('fumblesLost')),
    fd:n(g('firstDowns')),d3c:d3[0],d3a:d3[1],d4c:d4[0],d4a:d4[1],rzc:rz[0],rza:rz[1],drives:n(g('totalDrives')),top:mmss(g('possessionTime')),pen:pen[0],penYds:pen[1],defTD:n(g('defensiveTouchdowns'))};
}
function parseLine(pc,homeAbbr){
  if(!pc)return null;
  const m=/^([A-Z]{2,4})\s+([+-]?\d+(\.\d+)?)$/.exec(pc.details||'');
  let homeLine=null;
  if(m)homeLine=m[1]===homeAbbr?+m[2]:-(+m[2]);else if(/^(EVEN|PK|PICK)/i.test(pc.details||''))homeLine=0;
  const num=x=>{const v=parseFloat(x);return isFinite(v)&&v!==0?v:null};
  return {provider:pc.provider?.name||pc.provider||null,homeLine,ou:num(pc.overUnder),
    mlHome:num(pc.homeTeamOdds?.moneyLine),mlAway:num(pc.awayTeamOdds?.moneyLine),
    homeSpreadPx:num(pc.homeTeamOdds?.spreadOdds),awaySpreadPx:num(pc.awayTeamOdds?.spreadOdds),
    overPx:num(pc.overOdds),underPx:num(pc.underOdds)};
}
/* one ESPN summary -> two derived team-game records */
function derive(raw,meta){
  const comp=raw.header?.competitions?.[0]; if(!comp)return [];
  const cs=comp.competitors||[]; if(cs.length!==2)return [];
  const home=cs.find(c=>c.homeAway==='home'), away=cs.find(c=>c.homeAway==='away');
  const pc=(raw.pickcenter||[]).find(p=>p.details)||raw.pickcenter?.[0];
  const line=parseLine(pc,home.team?.abbreviation);
  const bt=raw.boxscore?.teams||[], bp=raw.boxscore?.players||[];
  const inj=raw.injuries||[];
  return [home,away].map(us=>{
    const them=us===home?away:home, tid=us.id||us.team?.id, oid=them.id||them.team?.id;
    const q=(us.linescores||[]).map(x=>n(x.displayValue??x.value));
    const rec={gid:meta.gid,season:meta.season,stype:meta.stype,week:meta.week,date:comp.date||meta.date,
      teamId:tid,abbr:us.team?.abbreviation,oppId:oid,opp:them.team?.abbreviation,home:us.homeAway==='home',neutral:!!comp.neutralSite,
      pf:n(us.score),pa:n(them.score),ot:q.length>4,q,
      market:line?{provider:line.provider,line:line.homeLine==null?null:(us===home?line.homeLine:-line.homeLine),ou:line.ou,
        ml:us===home?line.mlHome:line.mlAway,mlOpp:us===home?line.mlAway:line.mlHome,
        linePx:us===home?line.homeSpreadPx:line.awaySpreadPx,linePxOpp:us===home?line.awaySpreadPx:line.homeSpreadPx,overPx:line.overPx,underPx:line.underPx}:null,
      t:teamStats(bt.find(t=>t.team?.id===tid)),o:teamStats(bt.find(t=>t.team?.id===oid)),
      players:{},inj:(inj.find(x=>x.team?.id===tid)?.injuries||[]).map(i=>({id:i.athlete?.id,status:i.status||i.type?.description||null}))};
    const side=bp.find(p=>p.team?.id===tid);
    for(const cat of side?.statistics||[]){
      const L=cat.labels||[], col=k=>L.indexOf(k);
      for(const a of cat.athletes||[]){
        const id=a.athlete?.id; if(!id)continue;
        const p=rec.players[id]||(rec.players[id]={n:a.athlete?.displayName||'',s:a.athlete?.shortName||'',j:a.athlete?.jersey||''});
        const v=k=>a.stats?.[col(k)];
        if(cat.name==='passing'){const ca=pair(v('C/ATT')),sk=pair(v('SACKS'));p.pass={c:ca[0],a:ca[1],yds:n(v('YDS')),td:n(v('TD')),int:n(v('INT')),sk:sk[0]}}
        if(cat.name==='rushing')p.rush={car:n(v('CAR')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
        if(cat.name==='receiving')p.rec={rec:n(v('REC')),tgt:n(v('TGTS')),yds:n(v('YDS')),td:n(v('TD')),lng:n(v('LONG'))};
        if(cat.name==='defensive')p.def={tot:n(v('TOT')),sk:n(v('SACKS'))};
        if(cat.name==='interceptions')p.dint=n(v('INT'));
        if(cat.name==='kicking'){const fg=pair(v('FG')),xp=pair(v('XP'));p.kick={fgm:fg[0],fga:fg[1],xpm:xp[0],xpa:xp[1],pts:n(v('PTS'))}}
      }
    }
    return rec;
  });
}
/* trimmed raw copy: what derive() needs plus scoring plays and drive outcomes (no play text, news, video) */
function trimRaw(s){
  return {header:s.header,boxscore:s.boxscore,pickcenter:s.pickcenter,injuries:s.injuries,scoringPlays:s.scoringPlays,
    gameInfo:s.gameInfo&&{venue:s.gameInfo.venue?.fullName,attendance:s.gameInfo.attendance},
    drives:(s.drives?.previous||[]).map(d=>({team:d.team?.abbreviation,start:d.start?.yardLine,end:d.end?.yardLine,plays:d.offensivePlays,yds:d.yards,result:d.displayResult||d.result,score:d.isScore}))};
}
module.exports={derive,trimRaw,parseLine,teamStats};
