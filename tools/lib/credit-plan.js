/* When may basketball spend Odds API credits (3 a pull)? Football comes first in January: the playoff quarterfinals on Jan 1 and the NFL playoffs.
   Returns the credits that must be left for basketball to pull, or null on a day off. day = 'YYYY-MM-DD' (Eastern), wd = 'Mon'..'Sun' */
module.exports=function basketballFloor(day,wd){
  const wk=['Fri','Sat','Sun'].includes(wd), d=+day.slice(8);
  if(day.slice(5,7)==='01'){if(!wk)return null;
    if(wd==='Sat')return d<25?100:50;                      // Saturday is the big slate: always, unless credits are really short
    return d<=10?350:d<=18?200:d<=24?110:60}               // Friday and Sunday: only with more than football still needs this month
  return day>'2027-02-14'||wk?150:null};                   // weekends until the Super Bowl, then every day
