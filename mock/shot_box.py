"""Box scores fill their panel: python3 mock/shot_box.py OUTDIR"""
import sys,json,copy
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);errs=[]
D={l:json.loads((R/f'mock/real/pro-{l}.json').read_text()) for l in ('nba','nhl')}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
M="()=>{const r=document.querySelector(document.querySelector('#lbox')?'#lbc':'#right'),b=r.getBoundingClientRect(),T=[...r.querySelectorAll('.bt')];return {font:T[0]&&getComputedStyle(T[0]).fontSize,pad:r.style.getPropertyValue('--pad'),rows:r.querySelectorAll('tr').length,left:Math.round(b.bottom-Math.max(...T.map(t=>t.getBoundingClientRect().bottom))),over:T.filter(t=>t.getBoundingClientRect().right>b.right||t.getBoundingClientRect().bottom>b.bottom).length,cut:[...r.querySelectorAll('td:first-child')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText),short:[...r.querySelectorAll('.nm')].filter(e=>e.textContent===e.dataset.short).map(e=>e.textContent)}}"
def ath(n,j,st,pos='G'):
    f,l=n.split(' ',1);return {'athlete':{'displayName':n,'shortName':f[0]+'. '+l,'jersey':j,'position':{'abbreviation':pos}},'stats':st,'starter':False}
N=['Zoumana Traore','Teshaun Steele','Tristan Burth','Tim Walker','Danny Young Jr.','Moussa Camara','Kheni Briggs','Aidan Losiewicz','Isiah Rose','Andy Ramirez','Christopher Vander-Westhuizen','Jo Li']
def foot(n):   # n = (pass, rush, rec)
    c=lambda name,lab,k,st:{'name':name,'labels':lab,'athletes':[ath(N[i],str(i+2),st) for i in range(k)],'totals':st}
    return [c('passing',['C/ATT','YDS','AVG','TD','INT','SACKS','QBR','RTG'],n[0],['22/34','287','8.4','2','1','2-14','71.4','101.2']),c('rushing',['CAR','YDS','AVG','TD','LONG'],n[1],['14','63','4.5','1','18']),c('receiving',['REC','YDS','AVG','TD','LONG','TGTS'],n[2],['7','104','14.9','1','43','9']),
      c('defensive',['TOT','SOLO','SACKS','TFL','PD','QB HTS','TD'],min(9,n[2]+2),['7','5','1','2','1','2','0']),c('interceptions',['INT','YDS','TD'],1,['1','12','0']),c('kicking',['FG','PCT','LONG','XP','PTS'],1,['2/2','100.0','48','3/3','9']),c('punting',['NO','YDS','AVG','TB','In 20','LONG'],1,['4','180','45.0','0','2','54'])]
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1920,'height':1080});pg.on('pageerror',lambda e:errs.append(str(e)))
    def route(r):
        u=r.request.url;l='nhl' if 'nhl' in u else 'nba'
        if u.startswith('file:'):return r.continue_()
        if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
        if '/scoreboard' in u:return r.fulfill(json={**D[l]['board'],'events':[D[l]['postEv']]})
        if '/summary' in u:return r.fulfill(json=D[l]['post'])
        return r.abort()
    pg.route('**/*',route)
    def shot(n):print(n,pg.evaluate(M));pg.screenshot(path=out/f'{n}.png')
    for l in ('nba','nhl'):
        pg.goto((A/'pro.html').as_uri()+f"?lg={l}&game={D[l]['postEv']['id']}");pg.wait_for_timeout(900);shot(l)
    BB="([n,N])=>{const t={id:'8',team:{id:'8',abbreviation:'NHVN',displayName:'New Haven Chargers',shortDisplayName:'New Haven'}};window.nextHint=()=>'▼ Nebraska box score';summary={boxscore:{teams:[],players:[{team:{id:t.id},statistics:[{labels:['MIN','PTS','FG','3PT','FT','REB','AST','TO','STL','BLK','PF'],athletes:N.slice(0,n).map((x,i)=>({starter:i<5,athlete:{displayName:x,shortName:x[0]+'. '+x.split(' ').slice(1).join(' '),jersey:i+3,position:{abbreviation:'G'}},stats:[31-i,i?4:26,'10-20','4-11','10-12',12,5,1,0,1,2]})),totals:['','109','40-88','12-31','17-22','44','21','13','8','5','18']}]}]}};$('right').innerHTML=boxHTML(t);fitBox($('right'));fitNames($('right'))}"
    pg.goto((A/'cbb.html').as_uri()+f"?game={D['nba']['postEv']['id']}");pg.wait_for_timeout(900)
    for n in (10,12):pg.evaluate(BB,[n,N]);pg.wait_for_timeout(200);shot(f'cbb{n}')
    pg.goto((A/'cfb.html').as_uri()+f"?game={D['nba']['postEv']['id']}");pg.wait_for_timeout(900)
    for i,n in enumerate(((1,2,3),(2,4,5))):
        pg.evaluate("S=>{const t={id:'8',team:{id:'8',abbreviation:'NHVN',displayName:'New Haven Chargers',shortDisplayName:'New Haven'}};window.nextHint=()=>'▼ Nebraska box score';summary={boxscore:{teams:[],players:[{team:{id:t.id},statistics:S}]}};$('right').innerHTML=boxHTML(t);fitBox($('right'));fitNames($('right'))}",foot(n));pg.wait_for_timeout(200);shot(f'cfb{i}')
    pg.goto((A/'index.html').as_uri()+'?game=1');pg.wait_for_timeout(900)
    for i,n in enumerate(((1,2,3),(1,3,6),(2,6,10))):
        pg.evaluate("S=>{document.body.className='bx';summary={boxscore:{teams:[],players:[{team:{id:'8'},statistics:S}]}};renderBox({id:'8',team:{id:'8',abbreviation:'DET',shortDisplayName:'Lions'}})}",foot(n));pg.wait_for_timeout(200);shot(f'nfl{i}')
    b.close()
print('errors',errs or 'none')
