/* When may basketball spend Odds API credits (3 a pull, one pull a day)? Friday evening, Saturday and Sunday until the Super Bowl (Feb 14, 2027), then every day.
   Returns the credits that must be left for basketball to pull (football comes first), or null when it is off.
   day = 'YYYY-MM-DD', wd = 'Mon'..'Sun', hour = 0-23, all Eastern */
module.exports=function basketballFloor(day,wd,hour){
  if(day<='2027-02-14'&&!(wd==='Sat'||wd==='Sun'||wd==='Fri'&&hour>=16))return null;
  if(day.slice(5,7)==='01')return +day.slice(8)<25?100:50;   // what the NFL playoffs still need at the end of January
  return 150};
