/* Made-up tournament in ESPN's scoreboard format, for tests and screenshots. Every team, seed and score is invented.
   feed('before'|'opening'|'second'|'finalfour'|'over') -> {events:[...]} */
const MM=require('../app/src/main/assets/mm-core.js');
const R={Midwest:'HOU NSU CLEM IOWA ASU DRKE KU HPU BYU VCU MSU WOF MARQ USU TENN BRY',West:'MICH HOW AUB MIZ SJU UNLV UVA YALE UNC SDSU ILL MONT LOU UCLA CONN NAVY',
  East:'DUKE SIU UGA SMU WIS LIB ALA UVM TEX NCST GONZ TROY CREI MIA FLA COLG',South:'ARIZ SIE NOVA TCU ORE MCN PUR AKR BAY NEV TTU HOF OSU BUT ARK FUR'};
const ESPN={MSU:'127',ASU:'9',DUKE:'150',HOU:'248',KU:'2305',MICH:'130',ARIZ:'12',CONN:'41',FLA:'57',TENN:'2633',ALA:'333',GONZ:'2250',PUR:'2509',IOWA:'2294',CLEM:'228',BYU:'252',UCLA:'26',UNC:'153',ILL:'356',TEX:'251'};
const RES={0:'HOU 78 49,IOWA 71 68,ASU 77 70,KU 71 64,VCU 74 72,MSU 71 60,MARQ 69 66,TENN 75 51,MICH 84 55,AUB 73 70,SJU 68 61,UVA 66 58,UNC 79 71,ILL 83 62,UCLA 74 68,CONN 77 54,DUKE 88 57,UGA 71 65,WIS 64 59,ALA 80 69,NCST 72 67,GONZ 81 63,MIA 73 70,FLA 85 60,ARIZ 82 58,NOVA 70 63,ORE 77 70,PUR 74 61,NEV 69 66,TTU 78 65,OSU 71 64,ARK 76 59',
  1:'HOU 68 57,ASU 72 69,MSU 74 66,TENN 71 62,MICH 80 71,SJU 66 63,ILL 78 74,CONN 73 60,DUKE 80 66,ALA 77 70,GONZ 75 68,FLA 82 73,ARIZ 79 64,ORE 73 70,TTU 70 58,ARK 76 71',
  2:'ASU 74 71,MSU 68 64,MICH 75 61,CONN 72 70,DUKE 83 76,FLA 79 72,ARIZ 77 69,ARK 71 67',3:'MSU 73 70,MICH 76 69,DUKE 81 77,ARIZ 72 66',4:'MSU 70 68,ARIZ 75 71',5:'MSU 74 70'};
const NOTE=['1st Round','2nd Round','Sweet 16','Elite 8','Final Four','National Championship'];
const OPEN=[['HOU','NSU','LIU',71,64],['MICH','HOW','NJIT',68,62],['DUKE','SIU','UMBC',75,70],['BYU','VCU','SMC',41,38],['UNC','SDSU','OKLA',29,31],['ASU','DRKE','USC',null,null]];
const info={};let n=9000;
Object.entries(R).forEach(([reg,s])=>s.split(' ').forEach((a,i)=>info[a]={a,reg,seed:MM.SEEDS[i],id:ESPN[a]||String(++n)}));
const comp=(a,score,win,home)=>{const t=info[a]||{a,id:String(++n),seed:null};return {id:t.id,homeAway:home?'home':'away',winner:!!win,score:score==null?undefined:String(score),curatedRank:{current:t.seed??99},records:[{type:'total',summary:'25-9'}],team:{id:t.id,abbreviation:a,shortDisplayName:a,displayName:a,color:'2a5db0',alternateColor:'ffffff'}}};
const tbd=home=>({id:'-1',homeAway:home?'home':'away',curatedRank:{current:99},team:{id:'-1',abbreviation:'TBD',shortDisplayName:'TBD'}});
let eid=401900000;
const ev=(note,date,st,detail,cs,net)=>({id:String(++eid),date,status:{type:{state:st,shortDetail:detail,name:'STATUS'}},competitions:[{notes:[{headline:"NCAA Men's Basketball Championship - "+note}],competitors:cs,broadcasts:[{names:[net]}],timeValid:true}]});
function feed(stage){
  eid=401900000;const E=[], upto={before:-1,opening:-1,second:1,finalfour:3,over:5}[stage], win=[];
  OPEN.forEach(([o,a,b,x,y],i)=>{const st=stage==='before'?'pre':stage==='opening'?(i<3?'post':i<5?'in':'pre'):'post';const sc=st!=='pre';
    E.push(ev(info[a].reg+' Region - Opening Round','2027-03-16T'+(22+(i>>2))+':40Z',st,st==='post'?'Final':st==='in'?(i===3?'14:20 - 2nd':'Halftime'):'Tue, 10:10 PM',[comp(a,sc?(x??70):null,st==='post'),comp(b,sc?(y??61):null,false,true)],'truTV'))});
  const days=['18','20','26','28'], reg=Object.keys(R);
  for(let rd=0;rd<6;rd++){
    const res=RES[rd].split(',').map(s=>s.split(' '));win[rd]=[];
    res.forEach(([w,p,q],g)=>{
      const pr=rd===0?[R[reg[g>>3]].split(' ')[2*(g&7)],R[reg[g>>3]].split(' ')[2*(g&7)+1]]:[win[rd-1][2*g],win[rd-1][2*g+1]];
      let st=rd<=upto?'post':'pre', det='Final', live=null;
      if(stage==='second'&&rd===1&&![0,8,13].includes(g)){st='pre';if(g===1){st='in';det='3:41 - 2nd';live=[63,61]}if(g===2){st='in';det='Halftime';live=[34,38]}}
      win[rd][g]=st==='post'?w:null;
      const note=(rd<4?reg[g>>(3-rd)]+' Region - ':'')+NOTE[rd];
      const day=rd<4?`2027-03-${+days[rd]+(rd<2&&g%2?1:0)}`:rd===4?'2027-04-03':'2027-04-05';
      const openSlot=rd===0&&stage!=='second'&&stage!=='finalfour'&&stage!=='over'&&OPEN.some((o,i)=>o[1]===pr[1]&&!(stage==='opening'&&i<3));
      const c=pr.map((a,k)=>!a||(openSlot&&k===1)?tbd(k===1):comp(a,st==='post'?(a===w?p:q):live?live[k]:null,st==='post'&&a===w,k===1));
      if(st==='pre')det='3/20 - 8:40 PM EDT';
      if(rd>=2&&c.every(x=>x.id==='-1')&&stage!=='over')return; // later games often aren't in the feed yet
      E.push(ev(note,day+'T'+String(16+g%8).padStart(2,'0')+':10Z',st,det,g%3?c.slice().reverse():c,['CBS','TNT','TBS','truTV'][g%4]));
    });
  }
  E.push({id:'1',date:'2027-03-20T18:00Z',status:{type:{state:'post',shortDetail:'Final'}},competitions:[{notes:[{headline:'NIT - Second Round'}],competitors:[comp('X1',60),comp('X2',70,true,true)]}]});
  return {events:E};
}
const ids=a=>info[a].id;
module.exports={feed,info,ids,R,RES};
