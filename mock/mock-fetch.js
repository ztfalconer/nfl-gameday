// Simulated ESPN + Odds API responses for testing tools/build-data.js offline.
// node -r ./mock/mock-fetch.js tools/build-data.js /tmp/out
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;const r=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const T=[['8','DET','Lions','Detroit Lions','0076b6'],['3','CHI','Bears','Chicago Bears','0b162a'],['9','GB','Packers','Green Bay Packers','203731'],['16','MIN','Vikings','Minnesota Vikings','4f2683'],
  ['12','KC','Chiefs','Kansas City Chiefs','e31837'],['2','BUF','Bills','Buffalo Bills','00338d'],['21','PHI','Eagles','Philadelphia Eagles','004c54'],['6','DAL','Cowboys','Dallas Cowboys','041e42']];
const team=i=>({id:T[i][0],abbreviation:T[i][1],shortDisplayName:T[i][2],displayName:T[i][3],color:T[i][4],logo:''});
const ROSTER={};
T.forEach(([id,ab])=>{ROSTER[id]={qb:[ab+'-QB1',ab+' Quarterback'],rb:[[ab+'-RB1',ab+' Runner One',80,16],[ab+'-RB2',ab+' Runner Two',40,9]],
  wr:[[ab+'-WR1',ab+' Wideout One',85,6],[ab+'-WR2',ab+' Wideout Two',60,4],[ab+'-TE1',ab+' Tight End',45,4]]}});
ROSTER['8'].wr[0]=['DET-WR1','Amon-Ra St. Brown',90,7];ROSTER['8'].rb[0]=['DET-RB1','Jahmyr Gibbs',85,15];ROSTER['8'].qb=['DET-QB1','Jared Goff'];
const ath=(id,full,j)=>({id,displayName:full,shortName:full.split(' ').length>1?full[0]+'. '+full.split(' ').slice(1).join(' '):full,jersey:j});
function box(tid){
  const R=ROSTER[tid];
  const rush=R.rb.map(([id,f,y,c],i)=>({athlete:ath(id,f,String(20+i)),stats:[String(c+r(-3,3)),String(Math.max(0,y+r(-35,40))),'',String(rnd()<.4?1:0),String(r(5,40))]}));
  const rec=R.wr.map(([id,f,y,c],i)=>{const n=Math.max(0,c+r(-3,3));return {athlete:ath(id,f,String(80+i)),stats:[String(n),String(Math.max(0,y+r(-40,45))),'',String(rnd()<.35?1:0),String(r(8,45)),String(n+r(0,4))]}});
  return {team:{id:tid},statistics:[
    {name:'passing',labels:['C/ATT','YDS','AVG','TD','INT','SACKS','QBR','RTG'],athletes:[{athlete:ath(R.qb[0],R.qb[1],'9'),stats:[`${r(18,28)}/${r(28,38)}`,String(r(180,330)),'',String(r(0,3)),String(r(0,2)),'1-6','','']}]},
    {name:'rushing',labels:['CAR','YDS','AVG','TD','LONG'],athletes:rush},
    {name:'receiving',labels:['REC','YDS','AVG','TD','LONG','TGTS'],athletes:rec},
    {name:'defensive',labels:['TOT','SOLO','SACKS','TFL','PD','QB HTS','TD'],athletes:[{athlete:ath(tid+'-DE','Edge '+tid,'97'),stats:[String(r(2,7)),'3',String([0,0,1,1,2][r(0,4)]),'0','0','0','0']}]},
    {name:'kicking',labels:['FG','PCT','LONG','XP','PTS'],athletes:[{athlete:ath(tid+'-K','Kicker '+tid,'3'),stats:[`${r(1,3)}/3`,'',String(r(30,55)),'3/3',String(r(5,12))]}]}]};
}
const tstats=()=>[['totalYards',r(280,450)],['netPassingYards',r(170,310)],['rushingYards',r(70,170)],['firstDowns',r(15,27)],['thirdDownEff',`${r(3,8)}-${r(10,14)}`],['turnovers',r(0,3)],['sacksYardsLost',`${r(0,4)}-${r(0,25)}`],['totalPenaltiesYards',`${r(3,9)}-${r(20,80)}`],['possessionTime',`${r(25,35)}:${r(10,59)}`]].map(([name,v])=>({name,displayValue:String(v)}));
// schedule: 13 completed weeks + week 14 upcoming, 4 games a week
const EV={},WEEKS={};
for(let w=1;w<=14;w++){
  const order=[0,1,2,3,4,5,6,7].sort(()=>rnd()-.5);WEEKS[w]=[];
  for(let k=0;k<4;k++){
    const a=order[2*k],h=order[2*k+1],id=`g${w}-${k}`,done=w<14;
    const date=new Date(Date.UTC(2026,8,10+7*(w-1),17+(k%2)*3,0)).toISOString();
    const up=w===14?new Date(Date.now()+(k+1)*3600e3*3).toISOString():date;
    const as=done?r(10,38):0,hs=done?r(10,38):0;
    const line=[-7.5,-6.5,-3,-2.5,-1,1.5,3,4.5][r(0,7)],ou=[41.5,44.5,46.5,48.5,51.5][r(0,4)];
    const odds={details:line<0?`${T[h][1]} ${line}`:`${T[a][1]} ${-line}`,overUnder:ou,spread:line,
      homeTeamOdds:{moneyLine:line<0?r(-320,-120):r(105,260),spreadOdds:-110},awayTeamOdds:{moneyLine:line<0?r(105,260):r(-320,-120),spreadOdds:-110},overOdds:-110,underOdds:-110,provider:{name:'ESPN BET'}};
    const ev={id,date:up,week:{number:w},status:{type:{state:done?'post':'pre',completed:done}},competitions:[{status:{type:{state:done?'post':'pre',completed:done}},odds:[odds],broadcasts:[{names:['FOX']}],
      competitors:[{id:T[a][0],homeAway:'away',score:String(as),team:team(a)},{id:T[h][0],homeAway:'home',score:String(hs),team:team(h)}]}]};
    EV[id]={ev,odds,a,h};WEEKS[w].push(ev);
  }
}
function summary(id){
  const {ev,odds,a,h}=EV[id];const c=ev.competitions[0];
  const s={header:{id,week:ev.week.number,competitions:[{date:ev.date,competitors:c.competitors.map(x=>({...x,team:{abbreviation:x.team.abbreviation}}))}]},pickcenter:[odds]};
  if(c.status.type.completed)s.boxscore={teams:[{team:{id:T[a][0]},statistics:tstats()},{team:{id:T[h][0]},statistics:tstats()}],players:[box(T[a][0]),box(T[h][0])]};
  return s;
}
function oddsProps(eid){
  const {a,h}=EV[eid];const out={bookmakers:[{key:'draftkings',title:'DraftKings',markets:[]}]};const m=out.bookmakers[0].markets;
  const mk=(key,rows)=>m.push({key,outcomes:rows.flat()});
  const R=[ROSTER[T[a][0]],ROSTER[T[h][0]]];
  mk('player_reception_yds',R.flatMap(x=>x.wr.map(([_,f,y])=>[{name:'Over',description:f,price:-115,point:y-4.5},{name:'Under',description:f,price:-105,point:y-4.5}])));
  mk('player_rush_yds',R.flatMap(x=>x.rb.map(([_,f,y])=>[{name:'Over',description:f,price:-110,point:y-5.5},{name:'Under',description:f,price:-110,point:y-5.5}])));
  mk('player_receptions',R.flatMap(x=>x.wr.map(([_,f,y,c])=>[{name:'Over',description:f,price:-130,point:c-1.5},{name:'Under',description:f,price:+100,point:c-1.5}])));
  mk('player_anytime_td',R.flatMap(x=>[...x.rb,...x.wr].map(([_,f])=>[{name:'Yes',description:f,price:r(100,260)}])));
  return out;
}
global.fetch=async(url)=>{
  const u=new URL(url);const p=u.pathname,q=u.searchParams;let body;
  if(p.endsWith('/scoreboard')){const w=q.get('week')?+q.get('week'):14;body={season:{year:2026,type:2},week:{number:w},events:WEEKS[w]||[]}}
  else if(p.endsWith('/summary'))body=summary(q.get('event'));
  else if(p.endsWith('/americanfootball_nfl/events'))body=WEEKS[14].map(ev=>{const c=ev.competitions[0];return {id:'o-'+ev.id,home_team:c.competitors[1].team.displayName,away_team:c.competitors[0].team.displayName}});
  else if(/\/events\/o-(.+)\/odds$/.test(p))body=oddsProps(p.match(/o-(.+)\/odds$/)[1]);
  else return {ok:false,status:404,json:async()=>({}),headers:new Map()};
  return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),headers:new Map([['x-requests-remaining','480']])};
};
