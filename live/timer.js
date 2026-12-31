/* The clock for the price and stats jobs. GitHub's own timers start late or not at all, so this starts a job that is due whenever it is asked: by the Glance ticker's service about every 10 minutes, and by the app's own live-price checks.
   Needs the secret GH_TOKEN: a GitHub key limited to this repository with Actions read and write. Without it nothing happens and GitHub's timers carry on alone.
   Each job still decides which games need new prices and keeps its own daily limits, so starting it on time never spends past the free plans. */
const REPO='https://api.github.com/repos/ztfalconer/nfl-gameday/actions/workflows/';
/* every = minutes between starts, counted from the last start by anyone. hours = Eastern hours it runs in */
export const JOBS=[{file:'college-preview.yml',every:55,months:m=>m<7||m>8,hours:h=>h>=9||h<1},{file:'data.yml',every:110,months:m=>m<3||m>7,hours:h=>h>=6||h<2}];
export const eastern=now=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'numeric',month:'numeric'}).formatToParts(new Date(now)).map(x=>[x.type,+x.value]));return {h:p.hour,m:p.month}};
export async function tick(env,now=Date.now(),get=fetch){
  if(!env.GH_TOKEN)return ['no key'];const {h,m}=eastern(now),said=[],H={authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json','user-agent':'falcons-nest-live','x-github-api-version':'2022-11-28'};
  for(const j of JOBS){if(!j.months(m)||!j.hours(h)){said.push(j.file+': off hours');continue}
    try{const r=await get(REPO+j.file+'/runs?per_page=1&branch=main',{headers:H});if(!r.ok){said.push(j.file+': GitHub said '+r.status);continue}
      const run=(await r.json()).workflow_runs?.[0],age=run?(now-new Date(run.created_at))/6e4:1e9;
      if(run&&run.status!=='completed'&&age<60){said.push(j.file+': already running');continue}
      if(age<j.every){said.push(`${j.file}: ran ${Math.round(age)} minutes ago`);continue}
      const s=await get(REPO+j.file+'/dispatches',{method:'POST',headers:H,body:JSON.stringify({ref:'main'})});said.push(j.file+(s.ok?': started':': could not start, GitHub said '+s.status));
    }catch(e){said.push(j.file+': GitHub did not answer')}}
  return said}
