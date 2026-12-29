/* NFL playoff bracket engine (14 teams, 13 games). Pure functions, no page or network code, so Node can test them.
   Reads ESPN's scoreboard events and standings (for seeds). The NFL reseeds: after the wild card round the 1 seed plays the lowest seed left.
   Boxes: a/n (AFC/NFC) + w0-w2 (2v7, 3v6, 4v5), d0 (1 seed's game), d1, c; and sb. */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.PO=make()})(this,function(){
const ROUND={w:'Wild Card',d:'Divisional Round',c:'Championship',sb:'Super Bowl'}, WEEK={w:1,d:2,c:3,sb:5}, WC=[[2,7],[3,6],[4,5]];
/* dates shown until ESPN lists the game */
const SEASONS={2025:{sb:'Super Bowl LX',city:'Levi’s Stadium, Santa Clara'},
  2026:{sb:'Super Bowl LXI',city:'SoFi Stadium, Los Angeles',w:'Jan 16–18',d:'Jan 23–24',ac:'Sun, Jan 31 · 6:30 PM · CBS',nc:'Sun, Jan 31 · 3:00 PM · FOX',sbd:'Sun, Feb 14 · 6:30 PM · ABC'}};
function parseNote(s){s=String(s||'');if(/pro bowl/i.test(s))return null;if(/super bowl/i.test(s))return {r:'sb',f:null};
  const f=(/\b([AN])FC\b/.exec(s)||[])[1], r=/wild.?card/i.test(s)?'w':/division/i.test(s)?'d':/championship/i.test(s)?'c':null;return f&&r?{r,f:f.toLowerCase()}:null}
/* standings -> {id:{f,seed,rec,clinch,abbr,name}} ; clinch: * 1 seed, z division, y wild card, x playoffs, e out */
function seeds(st){const o={};for(const c of st?.children||[]){const f=/^N/.test(c.abbreviation||c.name)?'n':'a';
  for(const e of c.standings?.entries||[]){const g=n=>e.stats?.find(s=>s.name===n);o[e.team.id]={id:String(e.team.id),f,seed:+g('playoffSeed')?.value||null,rec:g('overall')?.displayValue||'',clinch:g('clincher')?.displayValue||'',abbr:e.team.abbreviation,name:e.team.shortDisplayName||e.team.name||e.team.abbreviation}}}return o}
const blank=(k,f,r)=>({k,f,r,id:null,date:null,state:'pre',detail:'',net:'',line:'',venue:'',timeSet:false,teams:[null,null],win:-1});
function build(events,standings){
  const S=seeds(standings), T=Object.values(S), bySeed=(f,n)=>T.find(t=>t.f===f&&t.seed===n)||null;
  const G={sb:blank('sb',null,'sb')};for(const f of ['a','n']){[0,1,2].forEach(i=>G[f+'w'+i]=blank(f+'w'+i,f,'w'));[0,1].forEach(i=>G[f+'d'+i]=blank(f+'d'+i,f,'d'));G[f+'c']=blank(f+'c',f,'c')}
  const lost=[];let real=false;
  for(const ev of events||[]){
    const c=ev.competitions?.[0], n=(c?.notes||[]).map(x=>parseNote(x.headline)).find(Boolean), st=ev.status?.type||{};if(!n||/postpon|cancel/i.test(st.name||''))continue;
    let L=(c.competitors||[]).filter(x=>+x.id>0&&!/^(TBD|AFC|NFC)$/i.test(x.team?.abbreviation||'')).map(x=>{const s=S[x.id]||{};return {id:String(x.id),f:s.f||n.f,seed:s.seed||null,abbr:x.team.abbreviation,name:x.team.shortDisplayName||x.team.name||x.team.abbreviation,rec:s.rec||'',score:x.score==null||x.score===''?null:+(x.score.value??x.score),winner:!!x.winner}});
    let k=n.r==='sb'?'sb':n.r==='c'?n.f+'c':null;
    if(!k&&L.length<2)continue;                                                             // no teams yet: which box it is isn't known
    const sd=L.map(t=>t.seed).filter(Boolean);
    if(n.r==='w'){const i=WC.findIndex(p=>sd.some(s=>p.includes(s)));k=i>=0?n.f+'w'+i:null;real=true}
    if(n.r==='d')k=n.f+(sd.includes(1)?'d0':'d1');
    if(!k||G[k].id){lost.push(ev.id);continue}
    L.sort((x,y)=>n.r==='sb'?(x.f==='n')-(y.f==='n'):(x.seed||9)-(y.seed||9));
    const o=G[k];Object.assign(o,{id:String(ev.id),date:ev.date,state:st.state||'pre',detail:st.shortDetail||'',net:String(c.broadcasts?.[0]?.names?.[0]||c.broadcast||'').split('/')[0].replace('Prime Video','Prime'),venue:c.venue?.fullName||'',timeSet:c.timeValid!==false&&!/TBD/.test(st.shortDetail||''),
      line:[c.odds?.[0]?.details,c.odds?.[0]?.overUnder!=null?'O/U '+c.odds[0].overUnder:''].filter(Boolean).join(' · ')});
    if(n.r==='sb'&&L.length===1)o.teams[L[0].f==='n'?1:0]=L[0];else o.teams=[L[0]||null,L[1]||null];
    if(o.state==='post')o.win=o.teams.findIndex(t=>t&&t.winner);
  }
  const clean=t=>t&&{...t,score:null,winner:false}, won=k=>G[k].win>=0?clean(G[k].teams[G[k].win]):null, bye={a:bySeed('a',1),n:bySeed('n',1)}, wait={};
  for(const f of ['a','n']){
    if(!real)WC.forEach((p,i)=>{G[f+'w'+i].teams=p.map(s=>bySeed(f,s))});                     // if the season ended today
    const W=[0,1,2].map(i=>won(f+'w'+i)).filter(Boolean).sort((x,y)=>x.seed-y.seed), d0=G[f+'d0'], d1=G[f+'d1'];
    if(!d0.id)d0.teams=[clean(bye[f]),W.length===3?W[2]:null];
    if(!d1.id&&W.length===3)d1.teams=[W[0],W[1]];
    if(!G[f+'c'].teams.some(Boolean)){const D=[won(f+'d0'),won(f+'d1')];G[f+'c'].teams=D[0]&&D[1]?D.sort((x,y)=>x.seed-y.seed):D}
    const i=f==='n'?1:0;if(!G.sb.teams[i])G.sb.teams[i]=won(f+'c');
  }
  const all=Object.values(G);
  return {G,bye,lost,projected:!real,live:all.filter(x=>x.state==='in'),next:all.filter(x=>x.state==='pre'&&x.id&&x.teams.every(Boolean)).sort((a,b)=>new Date(a.date)-new Date(b.date)),
    hunt:Object.fromEntries(['a','n'].map(f=>[f,T.filter(t=>t.f===f&&t.seed>7&&t.clinch!=='e').sort((x,y)=>x.seed-y.seed)])),teams:S,
    done:all.filter(x=>x.win>=0).length,champion:won('sb'),phase:!T.length&&!real?'empty':G.sb.win>=0?'over':real?'on':'projected'};
}
const L={aw0:{right:'ad0',down:'aw1'},aw1:{right:'ad0',up:'aw0',down:'aw2'},aw2:{right:'ad1',up:'aw1'},ad0:{left:'aw0',right:'ac',down:'ad1'},ad1:{left:'aw2',right:'ac',up:'ad0'},ac:{left:'ad0',right:'nc',up:'sb',down:'ad1'}};
const NAV={sb:{left:'ac',right:'nc',down:'ac'},...L}, MIR={left:'right',right:'left',up:'up',down:'down'}, flip=k=>k==='sb'?k:(k[0]==='a'?'n':'a')+k.slice(1);
for(const [k,v] of Object.entries(L))NAV[flip(k)]=Object.fromEntries(Object.entries(v).map(([d,t])=>[MIR[d],flip(t)]));
const move=(k,d)=>NAV[k]?.[d]||k, home=m=>(m.live[0]||m.next[0])?.k||(m.phase==='projected'?'aw0':'sb');
/* season that a date belongs to: January and February count toward the fall before */
const season=now=>{const d=new Date(now);return d.getUTCMonth()<6?d.getUTCFullYear()-1:d.getUTCFullYear()};
const API='https://site.api.espn.com/apis/';
const feeds=y=>[1,2,3,5].map(w=>`${API}site/v2/sports/football/nfl/scoreboard?seasontype=3&week=${w}&dates=${y}`), standings=y=>`${API}v2/sports/football/nfl/standings?season=${y}&seasontype=2`;
return {ROUND,WEEK,SEASONS,parseNote,seeds,build,move,home,season,feeds,standings};
});
