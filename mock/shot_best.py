"""Best prices -> player page -> back, injuries, and picking a player with the remote. Uses price files in DIR (cfb-data branch). python3 mock/shot_best.py OUTDIR DIR"""
import sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);D=Path(sys.argv[2])
F={k:json.loads((D/f'{k}.json').read_text()) for k in ('nfl','cfb','cbb','nba','nhl')};LIVE=[];AT='2026-12-30T16:30:00Z';errs=[]
def board(k):
    S={'nfl':(2026,2,17)}.get(k,(2026,3 if k=='cfb' else 2,1))
    def t(x,h):return {'homeAway':h,'id':x[0],'score':'0','team':{'id':x[0],'abbreviation':x[1],'displayName':x[2],'shortDisplayName':x[2],'location':x[2],'color':{'248':'c8102e','2483':'00934b','5':'e30526','13':'0056ae','254':'cc0000','2390':'005030'}.get(x[0],'1d428a'),'alternateColor':{'248':'ffffff','2483':'fee11a','2390':'f47321'}.get(x[0],'ffffff')},'records':[{'type':'total','name':'overall','summary':'10-5'}],'curatedRank':{'current':10}}
    return {'season':{'year':S[0],'type':S[1]},'week':{'number':S[2]},'events':[{'id':i,'date':e['d'],'name':'x','season':{'year':S[0],'type':S[1]},'status':{'type':{'state':'pre','shortDetail':''}},'competitions':[{'competitors':[t(e['h'],'home'),t(e['a'],'away')],'broadcasts':[{'names':['ESPN']}],'venue':{'fullName':'Arena'},'notes':[]}]} for i,e in F[k]['ev'].items()]}
OF="()=>[...document.querySelectorAll('.p,.tabs,.props,.who,#stage,.mk')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])"
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
KEY={'football/nfl':'nfl','college-football':'cfb','college-basketball':'cbb','basketball/nba':'nba','hockey/nhl':'nhl'}
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_context(viewport={'width':1920,'height':1080}).new_page();pg.clock.set_fixed_time('2026-12-30T16:31:00Z')
    def route(r):
        u=r.request.url
        if u.startswith('file:'):return r.continue_()
        if 'falcons-nest-live' in u:
            q=dict(x.split('=') for x in u.split('?')[1].split('&'));f=json.loads((D/(q['sport']+'.json')).read_text());g=(f.get('games') or {}).get(q['event']);LIVE.append(q)
            return r.fulfill(json={'at':AT,'lines':g,'props':(f.get('props',{}).get(q['event']) or {}).get('list',[])} if g else {'none':'x'},headers={'access-control-allow-origin':'*'})
        for k in F:
            if f'cfb-data/{k}.json' in u:return r.fulfill(json=F[k])
        if 'data/data.json' in u:return r.fulfill(path='/tmp/data.json',content_type='application/json')
        if 'scoreboard' in u:return r.fulfill(json=board(next(v for q,v in KEY.items() if q in u)))
        if '/summary' in u:return r.fulfill(json={})
        if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)))
    shot=lambda n:(pg.wait_for_timeout(500),print(n,pg.url.split('/')[-1][:110],pg.evaluate(OF)),pg.screenshot(path=out/f'{n}.png'))
    pg.goto((A/'start.html').as_uri());shot('b-start')
    pg.goto((A/'best.html').as_uri());pg.wait_for_selector('.ht');shot('b-hub');print('  tiles',pg.evaluate("TILES"),pg.evaluate("[...document.querySelectorAll('.ht')].filter(e=>e.scrollWidth>e.clientWidth+1).length"))
    path=[]
    for k in ('ArrowDown','ArrowDown','ArrowUp','ArrowRight','ArrowDown','ArrowUp','ArrowUp'):pg.keyboard.press(k);path.append(pg.evaluate("TILES[hf]"))
    print('  moves',path)
    for v in ('cfp','cfb'):pg.goto((A/'best.html').as_uri()+'?s='+v);pg.wait_for_selector('tr[data-i]');shot('b-best-'+v);print('  only',v,pg.evaluate("[cur().length,new Set(cur().map(r=>r.sp)).size,cur().every(r=>tab==='all'||inView(tab,r))]"))
    pg.keyboard.press('ArrowRight');print('  page',pg.evaluate("[foc,top0]"));pg.keyboard.press('Escape');pg.wait_for_selector('.ht')
    n=pg.evaluate("TILES.indexOf('nfl')");pg.evaluate("n=>{hf=n;hub()}",n);pg.keyboard.press('Enter');pg.wait_for_selector('tr[data-i]')
    for _ in range(14):pg.keyboard.press('ArrowDown')
    while pg.evaluate("cur()[foc].t")!='prop':pg.keyboard.press('ArrowDown')
    shot('b-best-nfl');want=pg.inner_text('tr.foc td:nth-child(2)');pg.keyboard.press('Enter');pg.wait_for_selector('.who');shot('b-nfl-player');print('  opened from',want.replace('\n',' | '))
    pg.keyboard.press('ArrowRight');pg.wait_for_timeout(200);print('  next stat',pg.inner_text('.mk .on'));pg.keyboard.press('Escape');pg.wait_for_selector('tr.foc');print('  back lands on',pg.inner_text('tr.foc td:nth-child(2)').split('\n')[0]==want.split('\n')[0])
    for k,n,view in (('nhl','b-nhl',3),('nba','b-nba',2),('cfb','b-cfb',4)):
        g=max(F[k]['props'],key=lambda i:len(F[k]['props'][i]['list']))
        pg.goto((A/'preview.html').as_uri()+f'?sport={k}&event={g}');pg.wait_for_selector('.odds');shot(n+'-lines')
        for _ in range(view):pg.keyboard.press('ArrowDown')
        pg.keyboard.press('Enter');pg.keyboard.press('ArrowDown');pg.keyboard.press('ArrowRight');shot(n+'-pick');pg.keyboard.press('Enter');pg.wait_for_selector('.who');shot(n+'-player')
        who=pg.inner_text('.who h2');pg.keyboard.press('ArrowDown');pg.wait_for_timeout(150);print('  ',who,'-> next',pg.inner_text('.who h2'));pg.keyboard.press('Escape');pg.wait_for_selector('.props tr.foc');pg.keyboard.press('Escape');print('   list, highlight off',pg.locator('tr.foc').count()==0)
        if k!='cfb':
            for _ in range(8):pg.keyboard.press('ArrowDown')
            shot(n+'-inj')
    b.close()
print('errors',errs or 'none')
print('live asks',len(LIVE),LIVE[:2])
