"""NFL menu tile -> odds & props, ▼ from a game, and basketball props, with made-up boards. python3 mock/shot_props.py OUTDIR"""
import sys,json,copy,re
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
base=[e for e in rd('nfl-2025')['events']] if isinstance(rd('nfl-2025'),dict) else rd('nfl-2025')
def pre(e,d):
    e=copy.deepcopy(e);e['status']['type'].update(state='pre',shortDetail='');e['date']=d;[c.update(score='0',winner=None) for c in e['competitions'][0]['competitors']];return e
ev=[pre(e,f'2027-01-0{3+i//4}T18:00Z') for i,e in enumerate(base[:6])];gid=ev[0]['id'];L=rd('nfl-props')
px={'games':{},'at':{gid:'2026-12-31T16:00:00Z'},'props':{gid:{'at':'2026-12-31T16:00:00Z','list':L}}}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>';errs=[]
OF="()=>[...document.querySelectorAll('.props,.tabs,.p,.stack,.hm-tiles,.ht')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])"
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_context(viewport={'width':1920,'height':1080}).new_page();pg.clock.set_fixed_time('2026-12-31T17:00:00Z');live=[]
    def route(r):
        u=r.request.url
        if u.startswith('file:') and u.split('?')[0].endswith('live.js'):return r.fulfill(body="window.LIVE_URL='https://live.test'",content_type='text/javascript')
        if u.startswith('file:'):return r.continue_()
        if 'live.test' in u:live.append(u);return r.fulfill(json={'at':'2026-12-31T16:59:30Z','lines':{'fanduel':{'sp':{'a':[3.5,-110],'h':[-3.5,-110]},'ml':{'a':150,'h':-170},'tot':{'o':[44.5,-110],'u':[44.5,-110]}}},'props':L},headers={'access-control-allow-origin':'*'})
        if 'nfl/scoreboard' in u:return r.fulfill(json={'season':{'year':2026,'type':2},'week':{'number':17},'events':ev})
        if 'data/data.json' in u:return r.fulfill(path='/tmp/data.json',content_type='application/json') if Path('/tmp/data.json').exists() else r.abort()
        if 'cfb-data' in u:return r.fulfill(json=px)
        if '/summary' in u:return r.fulfill(json={})
        if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto((A/'index.html').as_uri());pg.wait_for_timeout(1200);print('home',pg.locator('.ht').count(),pg.evaluate(OF));pg.screenshot(path=out/'nfl-home.png')
    for _ in range(6):pg.keyboard.press('ArrowRight')
    pg.keyboard.press('Enter');pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.odds');pg.wait_for_timeout(500);print('tile opens',pg.url.split('/')[-1],pg.inner_text('#title'),'live asks',len(live),'| lines',pg.inner_text('.odds').count('44.5'));pg.screenshot(path=out/'nfl-week.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/index.html');pg.wait_for_timeout(800)
    pg.goto((A/'index.html').as_uri()+'?game='+gid);pg.wait_for_timeout(1200);print('game view',pg.evaluate('viewList()[view]'),pg.evaluate('featId')==gid)
    for _ in range(8):
        if 'preview' in pg.url:break
        pg.keyboard.press('ArrowDown');pg.wait_for_timeout(400)
    pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.odds');print('▼ reaches',pg.url.split('/')[-1]);pg.keyboard.press('Enter');pg.wait_for_url('**/index.html?game=**');pg.wait_for_timeout(900);print('OK goes to',pg.evaluate('viewList()[view]'))
    b.close()
print('errors',errs or 'none')
