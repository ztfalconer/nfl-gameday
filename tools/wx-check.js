/* One-off check: kickoff weather for every NFL game still to play, from the real services. */
(async()=>{const Wx=require('../app/src/main/assets/wx.js');const j=await (await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=17')).json();
  for(const e of j.events||[]){const v=e.competitions[0].venue;const w=await Wx.get(v,e.date);console.log(e.shortName,'|',v.fullName,'|',JSON.stringify(v.address),v.indoor?'indoor':'','|',w?w.line+' | '+w.q.map(x=>x.k+' '+x.t+' '+x.wind).join(', '):'none')}
  const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=39.1&longitude=-84.5&hourly=temperature_2m');console.log('service answer',r.status)})().catch(e=>console.log(e.message));
