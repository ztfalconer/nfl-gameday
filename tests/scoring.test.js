const t=require('node:test'),A=require('node:assert'),S=require('../app/src/main/assets/scoring.js');
const at=(id,displayName,lastName,...stats)=>({athlete:{id,displayName,lastName},stats});
// Iowa v Notre Dame, Jan 1 2027, second quarter: ESPN's box score had no credit for Flanagan's touchdown catch
const game=()=>({boxscore:{players:[{team:{id:'87'},statistics:[
  {name:'passing',labels:['C/ATT','YDS','AVG','TD','INT'],athletes:[at('1','CJ Carr','Carr','5/5','80','16.0','0','0')]},
  {name:'rushing',labels:['CAR','YDS','AVG','TD','LONG'],athletes:[at('2','Nolan James Jr.','James Jr.','8','46','5.8','0','14'),at('3','Jonaz Walton','Walton','1','5','5.0','1','5'),at('1','CJ Carr','Carr','2','-15','-7.5','0','3')]},
  {name:'receiving',labels:['REC','YDS','AVG','TD','LONG'],athletes:[at('4','Micah Gilbert','Gilbert','1','50','50.0','0','50'),at('5','Jaden Greathouse','Greathouse','2','22','11.0','0','13'),at('2','Nolan James Jr.','James Jr.','1','5','5.0','0','5'),at('6','Cooper Flanagan','Flanagan','1','3','3.0','0','3')]}]}]},
  drives:{previous:[{team:{id:'87'},description:'11 plays, 75 yards, 5:38',plays:[{id:'a'}]}]},
  scoringPlays:[{id:'a',type:{text:'Passing Touchdown'},text:'CJ Carr pass complete to Cooper Flanagan for 3 yds, for a TD (S. Porath KICK)',awayScore:0,homeScore:7,period:{number:1},clock:{displayValue:'7:21'},team:{id:'87'},scoringType:{name:'touchdown',abbreviation:'TD'}},
   {id:'b',type:{text:'Rushing Touchdown'},text:'J. Walton run for 5 yds, for a TD (S. Porath KICK)',awayScore:0,homeScore:14,period:{number:1},clock:{displayValue:'5:26'},team:{id:'87'},scoringType:{name:'touchdown',abbreviation:'TD'}},
   {id:'c',type:{text:'Field Goal Good'},text:'C. Buhr 53 yd FG GOOD',awayScore:3,homeScore:14,period:{number:2},clock:{displayValue:'14:55'},team:{id:'2294'},scoringType:{name:'field-goal',abbreviation:'FG'}}]});
const td=(g,c,id)=>{const s=g.boxscore.players[0].statistics.find(x=>x.name===c);return s.athletes.find(x=>x.athlete.id===id).stats[3]};
t('missing touchdown is credited to passer and receiver, nothing else moves',()=>{const g=S.fixTDs(S.fixTDs(game()));
  A.deepEqual([td(g,'passing','1'),td(g,'receiving','6'),td(g,'rushing','3'),td(g,'rushing','1'),td(g,'rushing','2'),td(g,'receiving','4')],['1','1','1','0','0','0'])});
t('name styles',()=>{for(const x of ['Cooper Flanagan 3 Yd pass from CJ Carr (Spencer Porath Kick)','C.Carr pass complete short right to #6 C.Flanagan for 3 yards']){const g=game();g.scoringPlays[0].text=x;S.fixTDs(g);A.equal(td(g,'receiving','6'),'1',x);A.equal(td(g,'passing','1'),'1',x)}});
t('never lowers, and skips returns and unclear names',()=>{const g=game();g.boxscore.players[0].statistics[0].athletes[0].stats[3]='4';g.scoringPlays[1].type.text='Interception Return Touchdown';
  g.boxscore.players[0].statistics[1].athletes[1].stats[3]='0';g.boxscore.players[0].statistics[2].athletes.push(at('7','Cam Flanagan','Flanagan','1','2','2.0','0','2'));g.scoringPlays[0].text='C. Flanagan 3 yd pass from C. Carr';S.fixTDs(g);
  A.deepEqual([td(g,'passing','1'),td(g,'rushing','3'),td(g,'receiving','6')],['4','0','0']);S.fixTDs(null);S.fixTDs({})});
t('a touchdown scorer is always listed',()=>{const g=S.fixTDs(game()),r=S.topRows(g.boxscore.players[0].statistics[2].athletes,1,3,3);A.deepEqual(r.map(x=>x.athlete.id),['4','5','6'])});
t('rows',()=>{const r=S.rows(game());A.equal(r[0].text,'CJ Carr pass to Cooper Flanagan for 3 yds');A.equal(r[0].kick,'S. Porath kick');A.equal(r[0].drive,'11 plays, 75 yards, 5:38');A.equal(r[2].text,'C. Buhr 53 yd FG good');A.equal(r[2].tag,'FG')});
module.exports={game};
t('NFL wording, and the team total follows',()=>{const g=game(),p=g.boxscore.players[0],r=p.statistics[2];r.totals=['5','80','16.0','0','50'];
  r.athletes.push(at('9','Amon-Ra St. Brown',undefined,'3','30','10','0','12'));g.scoringPlays[0].text='Amon-Ra St. Brown 12 Yd pass from CJ Carr (Jake Bates Kick)';S.fixTDs(g);
  A.equal(td(g,'receiving','9'),'1');A.equal(td(g,'receiving','6'),'0');A.equal(r.totals[3],'1');A.equal(S.rows(g)[0].kick,'Jake Bates kick')});
