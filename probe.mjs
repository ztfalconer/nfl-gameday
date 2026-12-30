const PLAY_TEAM = { ARZ: 'ARI', BLT: 'BAL', CLV: 'CLE', HST: 'HOU', LA: 'LAR', WAS: 'WSH' };
export function injuryNews(data) {
  const out = [], hurt = new Map();
  for (const t of data.injuries || []) for (const i of t.injuries || []) {
    if (/^(out|injured reserve|suspen|physically|non-football)/i.test(i.status || '') && i.athlete?.displayName) out.push({ team: t.team?.abbreviation || '', name: i.athlete.displayName, at: Date.parse(i.date) || 0 });
  }
  const plays = data.drives ? [...(data.drives.previous || []), ...(data.drives.current ? [data.drives.current] : [])].flatMap((d) => d.plays || []) : [];
  const seen = new Set();
  for (const p of plays) {
    if (p.id && seen.has(p.id)) continue;
    seen.add(p.id);
    const [play, ...news] = String(p.text || '').split('** Injury Update:');
    const now = [...play.matchAll(/\b([A-Z]{2,3})-([A-Z][A-Za-z]*\.[A-Za-z.'\- ]+?) was injured during the play/g)].map((m) => [m[2], PLAY_TEAM[m[1]] || m[1]])
      .concat([...play.matchAll(/#\d+ ([A-Z][A-Za-z]*\.[A-Za-z.'\- ]+?) injured on the play/g)].map((m) => [m[1], '']));
    for (const [k, v] of hurt) if (play.includes(v.name) && !now.some(([n]) => n === v.name)) hurt.delete(k);
    for (const [name, team] of now) hurt.set(team + name, { name, team });
    for (const n of news) { const m = /([A-Z]{2,3})-([A-Z][A-Za-z]*\.[A-Za-z.'\- ]+?) has returned/.exec(n); if (m) hurt.delete((PLAY_TEAM[m[1]] || m[1]) + m[2]); }
  }
  return { out, hurt: [...hurt.values()] };
}


const B='https://site.api.espn.com/apis/site/v2/sports/',j=async(x)=>(await fetch(B+x)).json();
for(const [lg,d] of [['football/nfl','20261227'],['football/college-football','20261219'],['basketball/nba','20261230'],['hockey/nhl','20261230']])for(const e of (await j(lg+'/scoreboard?dates='+d)).events.slice(0,lg.includes('nfl')?9:3)){const s=await j(lg+'/summary?event='+e.id),n=injuryNews(s),pl=(s.drives?.previous||[]).flatMap(d=>d.plays||[]);
 console.log('##',e.shortName,'out',n.out.length,n.out.slice(0,2).map(o=>o.team+' '+o.name).join(', '),'| plays',pl.length,'injured',pl.filter(p=>/injured/.test(p.text||'')).length,'returned',pl.filter(p=>/has returned/.test(p.text||'')).length,'| still hurt:',n.hurt.map(h=>h.team+' '+h.name).join(', '));
 for(const p of pl)for(const m of (p.text||'').matchAll(/Injury Update:.*$/g))if(!/has returned/.test(m[0]))console.log('   ',m[0])}
