/* Live prices for the game open in the app: GET /live?sport=nfl|cfb|cbb|nba|nhl&event=ESPN_ID
   &max=SECONDS says an answer up to that old is fine: pages that list many games use it, and they stop at BULK requests left so the open game never runs out.
   &slips=1 adds the books' own bet ids, for links that open a bet slip.
   Runs on Cloudflare's free plan and holds PROPLINE_KEY as a secret. Nothing is fetched unless the app asks, and one game is fetched at most once a minute
   however many screens ask. With FLOOR requests left, or if PropLine fails, SharpAPI (secret SHARPAPI_KEY, optional) takes over; without it the app falls back to the hourly file. */
import PL from '../tools/lib/propline.js';
import SH from '../tools/lib/sharp.js';
import {tick} from './timer.js';
const S={nfl:['football_nfl','football/nfl',true],cfb:['football_ncaaf','football/college-football',true],cbb:['basketball_ncaab','basketball/mens-college-basketball',true],nba:['basketball_nba','basketball/nba',true],nhl:['hockey_nhl','hockey/nhl',true]}, FLOOR=25, BULK=150, HOLD=1800;
const H={'access-control-allow-origin':'*','content-type':'application/json'}, out=(o,status=200,age=0)=>new Response(JSON.stringify(o),{status,headers:{...H,'cache-control':age?'public, max-age='+age:'no-store'}});
export default {async fetch(req,env,ctx){
  const u=new URL(req.url),sp=S[u.searchParams.get('sport')],id=u.searchParams.get('event')||'';
  if(u.pathname==='/')return out({ok:true,key:!!env.PROPLINE_KEY,backup:!!env.SHARPAPI_KEY,timer:!!env.GH_TOKEN});
  // the timer's own check, on request: says what each job is doing, and starts one only if it is due. Asked of GitHub at most once a minute
  if(u.pathname==='/timer'){const c=caches.default,k=new Request('https://cache.local/timer'),hit=await c.match(k);if(hit)return out(await hit.json());const said={at:new Date().toISOString(),jobs:await tick(env)};
    ctx.waitUntil(c.put(k,new Response(JSON.stringify(said),{headers:{'cache-control':'public, max-age=60'}})));return out(said)}
  if(req.method!=='GET'||u.pathname!=='/live'||!sp||!/^\d{6,12}$/.test(id))return out({error:'bad request'},400);
  const C=caches.default,key=p=>new Request('https://cache.local/'+p),cached=async(p,age,f)=>{const hit=await C.match(key(p));if(hit)return hit.json();const v=await f();ctx.waitUntil(C.put(key(p),new Response(JSON.stringify(v),{headers:{'cache-control':'public, max-age='+age}})));return v};
  const want=Math.min(HOLD,Math.max(55,+u.searchParams.get('max')||55)),bulk=want>55,PX=`px/${sp[0]}/${id}`,SL=`sl/${sp[0]}/${id}`;let ids=null;
  try{
    const hit=await C.match(key(PX)),old=hit?await hit.json():null,ok=old&&Date.now()-old.t<1e3*(old.at?want:Math.min(want,300));
    const v=ok?old:await(async()=>{
      // which teams: ESPN's own record of the game (free), so only real games that haven't started are priced
      const g=await cached(`espn/${id}`,900,async()=>{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sp[1]}/summary?event=${id}`);if(!r.ok)return {};const c=(await r.json()).header?.competitions?.[0],t=k=>c?.competitors?.find(x=>x.homeAway===k);return c?{a:String(t('away')?.id||''),h:String(t('home')?.id||''),an:t('away')?.team?.displayName,hn:t('home')?.team?.displayName,date:c.date}:{}});
      const wait=new Date(g.date)-Date.now();if(!g.a||!g.h||!(wait>0&&wait<6*864e5))return {none:'not an upcoming game'};
      const left=await C.match(key('left')),n=left?+(await left.text()):null;let why='daily limit';if(bulk&&n!=null&&n<BULK)return old||{none:'saving requests'};
      if(n==null||n>=FLOOR)try{
        const pl=PL.client(env.PROPLINE_KEY),list=await cached('events/'+sp[0],1800,()=>pl.events(sp[0]).then(L=>L.map(({id,home_team_id,away_team_id,home_team,away_team,commence_time})=>({id,home_team_id,away_team_id,home_team,away_team,commence_time}))));
        const x=PL.find(list,g,g.date);why='not listed';
        if(x){const o=await pl.odds(sp[0],x.id,sp[2]),lines=PL.lines(o,g,true);if(pl.left()!=null)ctx.waitUntil(C.put(key('left'),new Response(String(pl.left()),{headers:{'cache-control':'public, max-age=900'}})));
          ids=PL.slips(o,g);ctx.waitUntil(C.put(key(SL),new Response(JSON.stringify(ids),{headers:{'cache-control':'public, max-age='+HOLD}})));
          if(Object.keys(lines).length)return {at:new Date().toISOString(),lines,props:PL.props(o,true)}}
      }catch(e){why='PropLine down'}
      if(!env.SHARPAPI_KEY||bulk)return old?.at?old:{none:why};   // the backup allows 12 requests a minute, so it only serves the open game
      const sh=SH.client(env.SHARPAPI_KEY,0),list=await cached('sh-events/'+sp[0],1800,()=>sh.events(sp[0])),x=SH.find(list,g,g.date,/ncaa/.test(sp[0]));if(!x)return {none:why};
      return cached(`sh/${sp[0]}/${id}`,sp[0]==='basketball_nba'?110:55,async()=>{const rows=await sh.odds(sp[0],x.id),lines=SH.lines(rows,sp[0],x.flip);if(!Object.keys(lines).length)return {none:why};
      return {at:new Date(Date.now()-6e4).toISOString(),lines,props:SH.props(rows,sp[0]),delayed:true}})})();   // their free prices run a minute behind
    if(v!==old){v.t=Date.now();ctx.waitUntil(C.put(key(PX),new Response(JSON.stringify(v),{headers:{'cache-control':'public, max-age='+HOLD}})))}
    const {t,...o}=v;if(u.searchParams.get('slips')&&o.at){const h=ids?null:await C.match(key(SL));o.slips=ids||(h?await h.json():undefined)}   // ids: this very answer's, since the copy just stored can't be read back yet
    return out(o,200,o.at?30:0);
  }catch(e){return out({error:'prices unavailable'},502)}
},
// Cloudflare's timer, every 15 minutes (wrangler.toml)
async scheduled(ev,env){if(env.GH_TOKEN)await fetch('https://api.github.com/repos/ztfalconer/nfl-gameday/actions/workflows/tests.yml/dispatches',{method:'POST',headers:{authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json','user-agent':'falcons-nest-live'},body:'{"ref":"main"}'});console.log((await tick(env)).join(' | '))}};
