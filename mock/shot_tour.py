"""Tournament bets pages from saved price files: python3 mock/shot_tour.py OUTDIR DIR NOW [phone]"""
import sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);D=Path(sys.argv[2]);now=sys.argv[3];PH=len(sys.argv)>4;errs=[]
OF="()=>[...document.querySelectorAll('.cd,.lgs,.tabs,#stage')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2).map(e=>[e.className||e.id,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])"
with sync_playwright() as p:
    b=p.chromium.launch();cx=b.new_context(viewport={'width':402,'height':874},screen={'width':402,'height':874},device_scale_factor=2,is_mobile=True,has_touch=True) if PH else b.new_context(viewport={'width':1920,'height':1080});pg=cx.new_page();pg.clock.set_fixed_time(now);H={'access-control-allow-origin':'*'}
    def rt(r):
        u=r.request.url;n=u.split('?')[0].split('/')[-1]
        if u.startswith('https://site.test/app/'):
            f=A/u.split('?')[0].replace('https://site.test/app/','')
            if n=='web.js':return r.fulfill(body=f.read_text()+(R/'web/phone.js').read_text(),content_type='text/javascript')
            if n=='phone.css':f=R/'web/phone.css'
            return r.fulfill(path=f) if f.exists() else r.fulfill(status=404)
        if u.startswith('file:'):return r.continue_()
        if 'raw.githubusercontent' in u and (D/n).exists():return r.fulfill(path=D/n,content_type='application/json',headers=H)
        if '/summary' in u:return r.fulfill(json={'predictor':{'homeTeam':{'gameProjection':'62.0'}}},headers=H)
        if 'scoreboard' in u:return r.fulfill(json={'events':[]},headers=H)
        if 'teamlogos' in u:return r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>',content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',rt);pg.on('pageerror',lambda e:errs.append(str(e)));root='https://site.test/app/' if PH else A.as_uri()+'/'
    for t in ('cfp','po','mm'):
        for i in range(4):
            pg.goto(f'{root}tour.html?t={t}&tab={i}');pg.wait_for_timeout(900);print(t,i,pg.evaluate(OF) if not PH else pg.evaluate("document.documentElement.scrollWidth"),pg.evaluate("[document.querySelectorAll('.cd').length,document.querySelector('.none')?.innerText]"));pg.screenshot(path=out/f'{t}{i}.png',full_page=PH)
    pg.goto(root+'tour.html?t=cfp');pg.wait_for_timeout(700)
    if not PH:
        for k in range(3):pg.keyboard.press('ArrowRight')
        print('page',pg.evaluate("document.querySelector('.pg2')?.innerText"));pg.keyboard.press('ArrowDown');print('tab',pg.evaluate("document.querySelector('.tabs .on').innerText"))
    pg.goto(root+'start.html?tournaments=1');pg.wait_for_timeout(500);pg.screenshot(path=out/'pick.png');print('errors',errs or 'none')
