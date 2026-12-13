/* ESPN data audit: records which fields actually exist, for the data availability matrix. Writes audit/*.json */
const fs=require('fs');fs.mkdirSync('audit',{recursive:true});
const B='https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const J=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u);return r.json()};
(async()=>{
  const out={};
  const cur=await J(B+'/scoreboard');out.current={season:cur.season,week:cur.week};
  // one completed game this season and one from each prior season
  const seasons=[cur.season.year,cur.season.year-1,cur.season.year-3,cur.season.year-5];
  out.seasons={};
  for(const y of seasons){
    try{
      const sb=await J(`${B}/scoreboard?dates=${y}&seasontype=2&week=5`);
      const ev=(sb.events||[]).find(e=>e.status?.type?.completed);
      const s=ev?await J(`${B}/summary?event=${ev.id}`):null;
      const t=s?.boxscore?.teams?.[0];
      const p=s?.boxscore?.players?.[0];
      out.seasons[y]={events:(sb.events||[]).length,gameId:ev?.id,summaryKeys:s?Object.keys(s):null,
        teamStats:t?.statistics?.map(x=>[x.name,x.label,x.displayValue]),
        playerCats:p?.statistics?.map(c=>({name:c.name,labels:c.labels,keys:c.keys,athleteKeys:Object.keys(c.athletes?.[0]||{}),athlete:c.athletes?.[0]?.athlete&&Object.keys(c.athletes[0].athlete),position:c.athletes?.[0]?.athlete?.position})),
        linescores:ev?.competitions?.[0]?.competitors?.[0]?.linescores?.length,
        pickcenter:s?.pickcenter?.map(x=>({provider:x.provider?.name,details:x.details,overUnder:x.overUnder,ml:[x.awayTeamOdds?.moneyLine,x.homeTeamOdds?.moneyLine],spreadOdds:[x.awayTeamOdds?.spreadOdds,x.homeTeamOdds?.spreadOdds],overOdds:x.overOdds,underOdds:x.underOdds,open:!!x.awayTeamOdds?.open,current:!!x.awayTeamOdds?.current})),
        injuries:s?.injuries?.map(x=>({team:x.team?.abbreviation,n:x.injuries?.length,sample:x.injuries?.[0]&&{status:x.injuries[0].status,type:x.injuries[0].type,keys:Object.keys(x.injuries[0])}})),
        drives:s?.drives?{previous:s.drives.previous?.length,playKeys:Object.keys(s.drives.previous?.[0]?.plays?.[0]||{}),samplePlay:s.drives.previous?.[0]?.plays?.[1]}:null,
        plays:s?.plays?.length,scoringPlays:s?.scoringPlays?.length,
        rosters:s?.rosters?{n:s.rosters.length,keys:Object.keys(s.rosters[0]||{}),entry:s.rosters[0]?.roster?.[0]}:null,
        gameInfo:s?.gameInfo&&Object.keys(s.gameInfo)};
    }catch(e){out.seasons[y]={error:String(e.message)}}
  }
  // upcoming game: what odds and injury info exist before kickoff
  const up=(cur.events||[]).find(e=>e.status?.type?.state==='pre');
  if(up){const s=await J(`${B}/summary?event=${up.id}`);out.upcoming={id:up.id,keys:Object.keys(s),pickcenter:s.pickcenter,injuries:s.injuries?.map(x=>({team:x.team?.abbreviation,n:x.injuries?.length,sample:x.injuries?.[0]})),odds:s.odds?.slice?.(0,2)}}
  // team-level endpoints
  for(const [k,u] of [['depthchart',`${B}/teams/8/depthcharts`],['injuriesTeam',`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/teams/8/injuries`],['roster',`${B}/teams/8/roster`],['teamStats',`${B}/teams/8/statistics`]]){
    try{const j=await J(u);out[k]={ok:true,keys:Object.keys(j),sample:JSON.stringify(j).slice(0,1500)}}catch(e){out[k]={ok:false,error:String(e.message)}}
  }
  fs.writeFileSync('audit/espn-audit.json',JSON.stringify(out,null,1));
  console.log('audit written');
})().catch(e=>{console.log('::error::'+e);process.exit(1)});
