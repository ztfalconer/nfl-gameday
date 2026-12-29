/* temporary: this week's NFL game through the same reader, to test the playoff page */
const PL=require('./lib/propline.js'),c=PL.client(process.env.PROPLINE_KEY.trim());
(async()=>{const e=(await c.events('football_nfl')).find(e=>/Ravens/.test(e.away_team)&&new Date(e.commence_time)>Date.now());console.log(JSON.stringify(PL.props(await c.odds('football_nfl',e.id,true))))})().catch(e=>console.log(e.message));
