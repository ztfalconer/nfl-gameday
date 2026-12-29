/* Live prices for the game open in the app: GET /live?sport=nfl|cfb|cbb|nba|nhl&event=ESPN_ID
   Runs on Cloudflare's free plan and holds PROPLINE_KEY as a secret. Nothing is fetched unless the app asks, and one game is fetched at most once a minute
   however many screens ask. It stops with FLOOR requests left, and the app falls back to the hourly file. */
import PL from '../tools/lib/propline.js';
const S={nfl:['football_nfl','football/nfl',true],cfb:['football_ncaaf','football/college-football',true],cbb:['basketball_ncaab','basketball/mens-college-basketball',true],nba:['basketball_nba','basketball/nba',true],nhl:['hockey_nhl','hockey/nhl',true]}, FLOOR=25;
const H={'access-control-allow-origin':'*','content-type':'application/json'}, out=(o,status=200,age=0)=>new Response(JSON.stringify(o),{status,headers:{...H,'cache-control':age?'public, max-age='+age:'no-store'}});
export default {async fetch(req,env,ctx){
  const u=new URL(req.url),sp=S[u.searchParams.get('sport')],id=u.searchParams.get('event')||'';
  if(u.pathname==='/')return out({ok:true,key:!!env.PROPLINE_KEY});
  if(req.method!=='GET'||u.pathname!=='/live'||!sp||!/^\d{6,12}$/.test(id))return out({error:'bad request'},400);
  const C=caches.default,key=p=>new Request('https://cache.local/'+p),cached=async(p,age,f)=>{const hit=await C.match(key(p));if(hit)return hit.json();const v=await f();ctx.waitUntil(C.put(key(p),new Response(JSON.stringify(v),{headers:{'cache-control':'public, max-age='+age}})));return v};
  try{
    const v=await cached(`px/${sp[0]}/${id}`,55,async()=>{
      // which teams: ESPN's own record of the game (free), so only real games that haven't started are priced
      const g=await cached(`espn/${id}`,900,async()=>{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sp[1]}/summary?event=${id}`);if(!r.ok)return {};const c=(await r.json()).header?.competitions?.[0],t=k=>c?.competitors?.find(x=>x.homeAway===k);return c?{a:String(t('away')?.id||''),h:String(t('home')?.id||''),an:t('away')?.team?.displayName,hn:t('home')?.team?.displayName,date:c.date}:{}});
      const wait=new Date(g.date)-Date.now();if(!g.a||!g.h||!(wait>0&&wait<6*864e5))return {none:'not an upcoming game'};
      const left=await C.match(key('left')),n=left?+(await left.text()):null;if(n!=null&&n<FLOOR)return {none:'daily limit'};
      const pl=PL.client(env.PROPLINE_KEY),list=await cached('events/'+sp[0],1800,()=>pl.events(sp[0]).then(L=>L.map(({id,home_team_id,away_team_id,home_team,away_team,commence_time})=>({id,home_team_id,away_team_id,home_team,away_team,commence_time}))));
      const x=PL.find(list,g,g.date);if(!x)return {none:'not listed'};
      const o=await pl.odds(sp[0],x.id,sp[2]);if(pl.left()!=null)ctx.waitUntil(C.put(key('left'),new Response(String(pl.left()),{headers:{'cache-control':'public, max-age=900'}})));
      return {at:new Date().toISOString(),lines:PL.lines(o,g),props:PL.props(o)}});
    return out(v,200,v.at?30:0);
  }catch(e){return out({error:'prices unavailable'},502)}
}};
