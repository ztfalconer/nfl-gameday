/* College Football Playoff bracket engine (12 teams, 11 games). Pure functions, no page or network code, so Node can test them.
   Reads ESPN's scoreboard events. Slots, by seed: quarterfinals 0 = 1 v 8/9, 1 = 4 v 5/12 (left side), 2 = 2 v 7/10, 3 = 3 v 6/11 (right side). */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.CFP=make()})(this,function(){
const SLOT={1:0,8:0,9:0,4:1,5:1,12:1,2:2,7:2,10:2,3:3,6:3,11:3}, BYE=[1,4,2,3], COUNT=[4,4,2,1];
const ROUND=['First Round','Quarterfinal','Semifinal','National Championship'];
/* semis = which bowl is on the left (1 and 4 seeds) and the right (2 and 3 seeds), used until ESPN fills in the teams */
const SEASONS={2025:{show:['2025-12-07','2026-01-22'],semis:['Peach','Fiesta'],city:'Hard Rock Stadium, Miami'},
  2026:{show:['2026-12-06','2027-01-28'],semis:['Orange','Sugar'],city:'Allegiant Stadium, Las Vegas'}};
function parseNote(s){s=String(s||'');if(!/College Football Playoff|\bCFP\b/i.test(s))return null;
  const rd=/first round/i.test(s)?0:/quarterfinal/i.test(s)?1:/semifinal/i.test(s)?2:/national championship/i.test(s)?3:null;if(rd==null)return null;
  const b=/\b(Rose|Sugar|Orange|Cotton|Peach|Fiesta)\s+Bowl/i.exec(s);return {rd,bowl:b?b[1][0].toUpperCase()+b[1].slice(1).toLowerCase():null}}
function team(c){const t=c.team||{},s=c.curatedRank?.current;if(!c.id||+c.id<0||/^TBD$/i.test(t.abbreviation||''))return null;
  return {id:String(c.id),seed:s>=1&&s<=12?s:null,abbr:t.abbreviation,name:t.location||t.shortDisplayName||t.abbreviation,score:c.score==null||c.score===''?null:+(c.score.value??c.score),winner:!!c.winner}}
function parseEvent(ev){const c=ev.competitions?.[0];if(!c)return null;const n=(c.notes||[]).map(x=>parseNote(x.headline)).find(Boolean);if(!n)return null;const st=ev.status?.type||{};
  return {...n,id:String(ev.id),date:ev.date,state:st.state||'pre',detail:st.shortDetail||'',off:/postpon|cancel/i.test(st.name||''),timeSet:c.timeValid!==false&&!/TBD/.test(st.shortDetail||''),
    net:String(c.broadcasts?.[0]?.names?.[0]||c.broadcast||'').split('/')[0],venue:c.venue?.fullName||'',line:[c.odds?.[0]?.details,c.odds?.[0]?.overUnder!=null?'O/U '+c.odds[0].overUnder:''].filter(Boolean).join(' · '),teams:(c.competitors||[]).map(team)}}
function build(events,year){
  const P=(events||[]).map(parseEvent).filter(p=>p&&!p.off).sort((a,b)=>a.rd-b.rd||new Date(a.date)-new Date(b.date)), S=SEASONS[year]||{};
  const G=COUNT.map((n,rd)=>Array.from({length:n},(_,g)=>({rd,g,id:null,date:null,state:'pre',detail:'',net:'',venue:'',bowl:rd===2?S.semis?.[g]||null:null,timeSet:false,teams:[null,null],win:-1})));
  // a team keeps its first seed all the way through, even if ESPN's ranking number changes later
  const seed={};P.forEach(p=>p.teams.forEach(t=>{if(t&&t.seed&&!seed[t.id])seed[t.id]=t.seed}));
  const lost=[], sd=t=>t?seed[t.id]||null:null;
  for(const p of P){
    const k=p.teams.map(sd).find(Boolean), q=k?SLOT[k]:null;
    let g=p.rd===3?0:p.rd===2?(q!=null?q>>1:(S.semis||[]).indexOf(p.bowl)):q;
    if(g==null||g<0)g=G[p.rd].findIndex(x=>!x.id);                                   // nothing known yet: next empty box
    if(g<0||G[p.rd][g].id){lost.push(p);continue}
    const side=t=>{const s=sd(t);if(!s)return null;return p.rd===0?+(s>8):p.rd===1?+(s!==BYE[g]):p.rd===2?SLOT[s]&1:SLOT[s]>>1};
    let T=[null,null];p.teams.filter(Boolean).forEach(t=>{let i=side(t);if(i==null||T[i])i=T[0]?1:0;T[i]={...t,seed:sd(t)}});
    const {teams,...rest}=p;Object.assign(G[p.rd][g],rest,{g,bowl:p.bowl||G[p.rd][g].bowl,teams:T});
    if(p.state==='post')G[p.rd][g].win=T.findIndex(t=>t&&t.winner);
  }
  // winners move on even before ESPN fills in the next game
  const put=(f,o,k)=>{if(f.win>=0&&!o.teams[k])o.teams[k]={...f.teams[f.win],score:null,winner:false}};
  G[0].forEach((f,g)=>put(f,G[1][g],1));G[1].forEach((f,g)=>put(f,G[2][g>>1],g&1));G[2].forEach((f,g)=>put(f,G[3][0],g));
  const flat=G.flat();
  return {G,lost,live:flat.filter(x=>x.state==='in'),next:flat.filter(x=>x.state==='pre'&&x.id&&x.teams.every(Boolean)).sort((a,b)=>new Date(a.date)-new Date(b.date)),
    done:flat.filter(x=>x.win>=0).length,champion:G[3][0].win>=0?G[3][0].teams[G[3][0].win]:null,phase:!flat.some(x=>x.id)?'empty':G[3][0].win>=0?'over':'on'};
}
/* where each arrow press goes; boxes are "round-slot" */
const LEFT={'0-0':{right:'1-0',down:'0-1'},'0-1':{right:'1-1',up:'0-0'},'1-0':{left:'0-0',right:'2-0',down:'1-1'},'1-1':{left:'0-1',right:'2-0',up:'1-0'},'2-0':{left:'1-0',right:'2-1',up:'3-0',down:'1-1'}};
const flip=k=>k==='3-0'?k:k[0]==='2'?'2-'+(1-k[2]):k[0]+'-'+(+k[2]+(k[2]<2?2:-2)), MIR={left:'right',right:'left',up:'up',down:'down'};
const NAV={'3-0':{left:'2-0',right:'2-1',down:'2-0'},...LEFT};
for(const [k,v] of Object.entries(LEFT))NAV[flip(k)]=Object.fromEntries(Object.entries(v).map(([d,t])=>[MIR[d],flip(t)]));
const move=(k,d)=>NAV[k]?.[d]||k;
const home=m=>{const x=m.live[0]||m.next[0]||m.G[3][0];return x.rd+'-'+x.g};
function season(now){const d=new Date(now).toLocaleDateString('en-CA',{timeZone:'America/New_York'});for(const [y,s] of Object.entries(SEASONS))if(d>=s.show[0]&&d<=s.show[1])return +y;return null}
/* ESPN's own list of just the playoff games for a season */
const feed=y=>`https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?seasontype=3&week=999&dates=${y}`;
/* the bowl's own logo, from ESPN's name for the game ("Valero Alamo Bowl", "... Quarterfinal at the Vrbo Fiesta Bowl"). Logos courtesy of SportsLogos.Net */
const BOWLS=['68-ventures','birmingham','gasparilla','hawaii','holiday','independence','las-vegas','mayo','myrtle-beach','new-mexico','new-orleans','salute-to-veterans','alamo','arizona','citrus','cotton','fiesta','first-responder','gator','liberty','music-city','orange','peach','pop-tarts','reliaquest','rose','sugar','sun','texas'];
const bowlLogo=note=>{const n=' '+String(note||'').toLowerCase().replace(/[ʻ‘’'`]/g,'').replace(/[^a-z0-9]+/g,' ')+' ',b=BOWLS.find(k=>n.includes(' '+k.replace(/-/g,' ')+' bowl '));return b?'logos/bowls/'+b+'.png':null};
const CREDIT='Logo courtesy of <a href="https://www.sportslogos.net/">SportsLogos.Net</a>';
return {bowlLogo,CREDIT,SEASONS,ROUND,SLOT,parseNote,parseEvent,build,move,home,season,feed};
});
