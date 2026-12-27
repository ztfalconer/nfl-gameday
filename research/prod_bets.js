/* Exports every bet the production tracker makes, using production's own selection, grading and closing-line code.
   Read-only: loads tools/portfolio.js as is and captures its internal bet list.
   Usage: node research/prod_bets.js <ledger-dir> <history-dir> <out.json> */
const fs=require('fs'),path=require('path'),Module=require('module');
const [,,L,H,OUT]=process.argv, file=path.join(__dirname,'../tools/portfolio.js');
let src=fs.readFileSync(file,'utf8');const mark='const pars=parlays.map';
if(src.split(mark).length!==2)throw new Error('portfolio.js changed; update research/prod_bets.js');
src=src.replace(mark,'module.exports._singles=singles;'+mark);
const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(src,file);
const OH=require('../tools/lib/odds-history.js');
const recs=fs.readdirSync(path.join(H,'games')).filter(f=>/^\d{4}\.json$/.test(f)).flatMap(f=>JSON.parse(fs.readFileSync(path.join(H,'games',f),'utf8')));
const games={};for(const r of recs)if(r.home)games[r.gid]={home:r.abbr,away:r.opp};
const V=JSON.parse(fs.readFileSync(path.join(H,'backtest/validation.json'),'utf8'));
m.exports.compute({ledgerDir:L,recs,oddsRows:OH.load(L),closes:OH.loadCloses(L),slate:[],games,active:V.activeModel,snaps:require('../tools/participation.js').load(H)});
fs.writeFileSync(OUT,JSON.stringify(m.exports._singles));console.log(m.exports._singles.length,'bets');
