const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const w={addEventListener(){}};const src=fs.readFileSync('app/src/main/assets/web.js','utf8');vm.runInNewContext(src,{window:w,location:{protocol:'file:'},Date,String});
test('color logos: Utah red, Notre Dame unchanged, other leagues untouched',()=>{const u=(l,t)=>`https://a.espncdn.com/i/teamlogos/${l}/500-dark/${t}.png`;assert.equal(w.teamLogo(u('ncaa','254')),u('ncaa','254').replace('500-dark','500'));assert.equal(w.teamLogo(u('ncaa','87')),u('ncaa','87'));assert.equal(w.teamLogo(u('nfl','det')),u('nfl','det'))});
test('event logos: Winter Classic, Stadium Series and Finals; dated ones expire',()=>{const t=Date.parse('2026-12-31'),z=Date.parse('2027-12-31');
  for(const [l,n,f] of [['nhl','NHL Winter Classic','winter-classic'],['nhl','Navy Federal Credit Union Stadium Series','stadium-series'],['nba','NBA Finals - Game 1','nba-finals']]){assert.equal(w.eventLogo(l,n,t),`logos/events/${f}.png`);assert.ok(fs.existsSync(`app/src/main/assets/logos/events/${f}.png`))}
  assert.equal(w.eventLogo('nhl','NHL Winter Classic',z),null);assert.equal(w.eventLogo('nba','',t),null)});
