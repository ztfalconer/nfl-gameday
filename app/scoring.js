/* Scoring plays page, and touchdown credit for the box score.
   ESPN's live college box score can miss a touchdown that its own scoring list has. fixTDs raises a player's TD count to what the scoring list shows; it never lowers one. */
(function(root){
const nz=s=>String(s||'').toLowerCase().replace(/[’']/g,"'").replace(/\b(jr|sr|ii|iii|iv)\b\.?/g,'').replace(/[.\s]+/g,' ').trim();
const main=t=>String(t||'').replace(/\s*\([^()]*\)\s*$/,'');            // without the trailing (kick)
const has=(text,a)=>{const t=' '+nz(text).replace(/[,()#]/g,' ')+' ',f=nz(a.displayName),p=f.split(' '),last=nz(a.lastName)||p.slice(1).join(' ');
  return !!f&&t.includes(' '+f+' ')||!!last&&t.includes(' '+p[0][0]+' '+last+' ')};
const kind=p=>{const t=p.type?.text||'';return p.scoringType?.name&&p.scoringType.name!=='touchdown'?'':/return|interception|fumble|block|defensive/i.test(t)?'':/pass/i.test(t)?'pass':/rush/i.test(t)?'rush':''};
function fixTDs(sum){
  const plays=sum?.scoringPlays||[];
  for(const P of sum?.boxscore?.players||[]){
    const cat=n=>P.statistics?.find(s=>s.name===n),n=new Map();
    const add=(c,text,skip)=>{const S=cat(c);if(!S)return null;const m=(S.athletes||[]).filter(x=>x.athlete&&x.athlete.id!==skip&&has(text,x.athlete));
      if(m.length!==1)return null;const k=m[0];n.set(k,(n.get(k)||0)+1);return k.athlete.id};   // two possible players: leave ESPN's number alone
    for(const p of plays){if(p.team?.id!==P.team?.id)continue;const k=kind(p),t=main(p.text);
      if(k==='rush')add('rushing',t);else if(k==='pass')add('receiving',t,add('passing',t))}
    for(const c of ['passing','rushing','receiving']){const S=cat(c),i=S?.labels?S.labels.indexOf('TD'):-1;if(i<0)continue;
      for(const x of S.athletes||[])if(n.has(x)&&n.get(x)>(+x.stats[i]||0))x.stats[i]=String(n.get(x));
      const sum=(S.athletes||[]).reduce((t,x)=>t+(+x.stats[i]||0),0);if(S.totals&&sum>(+S.totals[i]||0))S.totals[i]=String(sum)}
  }
  return sum;
}
// the n players to list, by the given stat; anyone with a touchdown always makes it
function topRows(list,si,ti,n){
  const v=(x,i)=>parseFloat(x.stats[i])||0,A=list.slice().sort((x,y)=>v(y,si)-v(x,si)),T=A.slice(0,n);
  for(const x of A.slice(n))if(ti>=0&&v(x,ti)>0){const j=T.map(y=>v(y,ti)>0).lastIndexOf(false);if(j<0)T.push(x);else{T.splice(j,1);T.push(x)}}
  return T;
}
const TAG={TD:'TD',FG:'FG',SF:'SAF',SAF:'SAF'};
function rows(sum){
  const drives=[...(sum?.drives?.previous||[]),sum?.drives?.current].filter(Boolean);
  return (sum?.scoringPlays||[]).map(p=>{
    const d=drives.find(d=>(d.plays||[]).some(x=>x.id===p.id)),kick=(/\(([^()]*)\)\s*$/.exec(p.text||'')||[])[1]||'',q=p.period?.number||1;
    const ab=p.scoringType?.abbreviation||p.type?.abbreviation||'';
    return {team:p.team?.id,tag:TAG[ab]||(/safety/i.test(p.scoringType?.name||p.type?.text||'')?'SAF':ab),q:q<=4?'Q'+q:q===5?'OT':(q-4)+'OT',clock:q<=4?p.clock?.displayValue||'':'',
      text:main(p.text).replace(/\bpass complete to\b/i,'pass to').replace(/,?\s*for a TD\b\.?/i,'').replace(/\bGOOD$/,'good'),kick:kick.replace(/\bkick\b/i,'kick'),drive:d&&d.team?.id===p.team?.id&&d.description||'',a:p.awayScore,h:p.homeScore}});
}
function html(sum,a,h,logo,esc){
  const R=rows(sum);if(!R.length)return '<div class="none">No scoring yet</div>';
  const n=R.length;
  return `<div class="sp ${n>8?'many':''}" style="--n:${Math.max(n,n>8?9:7)}">${R.map(r=>{const t=r.team===a.id?a:h;
    return `<div class="sr2"><div class="w"><b>${r.q}</b>${esc(r.clock)}</div><img src="${logo(t)}" alt="${esc(t.team.abbreviation)}"><i class="tg ${r.tag==='TD'?'td':''}">${esc(r.tag)}</i><div class="x"><div>${esc(r.text)}</div><small>${esc([r.kick,r.drive].filter(Boolean).join(' · '))}</small></div><div class="s num"><small>${esc(a.team.abbreviation)}</small><b class="${t===a?'on':''}">${esc(r.a)}</b><b class="${t===h?'on':''}">${esc(r.h)}</b><small>${esc(h.team.abbreviation)}</small></div></div>`}).join('')}</div>`;
}
if(typeof document!=='undefined'){const s=document.createElement('style');s.textContent=`
.bxcols>.sp,.bxcols>.none{grid-column:1/-1}.bxcols>.sp{height:100%}.sp{flex:1;min-height:0;display:grid;grid-template-rows:repeat(var(--n),minmax(0,1fr));padding:4px 18px 8px}
.sr2{display:grid;grid-template-columns:84px 46px 58px minmax(0,1fr) auto;gap:14px;align-items:center;border-bottom:1px solid #151d2b;min-height:0;overflow:hidden}
.sr2 .w{font-size:22px;color:var(--dim);line-height:1.2}.sr2 .w b{display:block;color:var(--gold)}.sr2 img{width:46px;height:46px;object-fit:contain}
.sr2 .tg{font-style:normal;font-weight:800;font-size:20px;text-align:center;border:1px solid #3a4865;border-radius:7px;padding:3px 0;color:#c9d2e0}.sr2 .tg.td{background:var(--gold);border-color:var(--gold);color:#16110a}
.sr2 .x{min-width:0;font-size:27px;font-weight:700;line-height:1.15}.sr2 .x div{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.sr2 .x small{display:block;font-size:19px;font-weight:400;color:var(--dim);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr2 .s{display:flex;align-items:baseline;gap:9px;font-size:34px}.sr2 .s b{color:var(--dim);min-width:38px;text-align:center}.sr2 .s b.on{color:var(--txt)}.sr2 .s small{font-size:16px;color:var(--mute)}
.sp.many .sr2 .w{font-size:19px;white-space:nowrap}.sp.many .sr2 .w b{display:inline;margin-right:5px}.sp.many .sr2 img{width:32px;height:32px}.sp.many .sr2 .tg{font-size:16px;padding:1px 0}.sp.many .sr2 .x{font-size:22px}.sp.many .sr2 .x div{-webkit-line-clamp:1}.sp.many .sr2 .x small{display:none}.sp.many .sr2 .s{font-size:25px}
html.phone .sp{display:block;padding:0 14px 10px}html.phone .sp .sr2{grid-template-columns:38px 28px minmax(0,1fr) auto;gap:10px;padding:10px 0;overflow:visible}html.phone .sp .sr2 .tg{display:none}
html.phone .sp .sr2 .w{font-size:12px}html.phone .sp .sr2 .w b{display:block;margin:0}html.phone .sp .sr2 img{width:28px;height:28px}html.phone .sp .sr2 .x{font-size:15px}html.phone .sp .sr2 .x div{display:block}html.phone .sp .sr2 .x small{display:block;font-size:12px;white-space:normal}
html.phone .sp .sr2 .s{font-size:18px;gap:5px}html.phone .sp .sr2 .s b{min-width:22px}html.phone .sp .sr2 .s small{display:none}`;document.head.appendChild(s)}
root.Scoring={fixTDs,topRows,rows,html};
if(typeof module!=='undefined')module.exports=root.Scoring;
})(typeof window!=='undefined'?window:globalThis);
