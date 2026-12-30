const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path'),{bowlLogo}=require('../app/src/main/assets/cfp-core.js'),A=path.join(__dirname,'../app/src/main/assets/');
test('bowl names find their own logo, and every logo is in the app',()=>{
  const W={'Las Vegas Bowl':'las-vegas','Sheraton Hawaiʻi Bowl':'hawaii',"Duke's Mayo Bowl":'mayo','JLab Birmingham Bowl':'birmingham','IS4S Salute to Veterans Bowl':'salute-to-veterans','68 Ventures Bowl':'68-ventures','AWM New Orleans Bowl':'new-orleans','Isleta New Mexico Bowl':'new-mexico','The Onion Holiday Bowl':'holiday','Myrtle Beach Bowl':'myrtle-beach',
    'Radiance Technologies Independence Bowl':'independence','Union Home Mortgage Gasparilla Bowl':'gasparilla','Pop-Tarts Bowl':'pop-tarts',"Kinder's Texas Bowl":'texas','Goodyear Cotton Bowl Classic':'cotton','Rose Bowl Game Pres. by Prudential':'rose'};
  for(const [n,k] of Object.entries(W)){assert.equal(bowlLogo(n),`logos/bowls/${k}.png`);assert.ok(fs.existsSync(A+bowlLogo(n)))}
  for(const n of ['CURE Auto Insurance Boca Raton Bowl','StaffDNA Cure Bowl','Frisco Bowl',''])assert.equal(bowlLogo(n),null)});
