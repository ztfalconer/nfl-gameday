"""NBA and NHL: menu, scores page (upcoming, final), odds and every props page, on real Dec 29 2026 data; TV and phone. python3 mock/shot_pro.py OUTDIR"""
import sys,json,copy,threading,http.server,functools,shutil,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);errs=[]
S=Path(tempfile.mkdtemp())/'app';shutil.copytree(R/'app/src/main/assets',S);[shutil.copy(R/'web'/f,S) for f in ('phone.css','phone-icon.png')];(S/'web.js').write_text((S/'web.js').read_text()+(R/'web/phone.js').read_text())
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(S.parent)));threading.Thread(target=srv.serve_forever,daemon=True).start();B=f'http://127.0.0.1:{srv.server_port}/app/'
D={l:json.loads((R/f'mock/real/pro-{l}.json').read_text()) for l in ('nba','nhl')}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
OF="()=>[...document.querySelectorAll('.p,.props,.tabs,.stack,.t,.panel,#right,#feat,main>*')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])"
OV="()=>{const W=innerWidth,o=[];document.querySelectorAll('.t *,.p,.p *,.match *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>W+1||r.left<-1))o.push(e.tagName+'.'+e.className)});return [...new Set(o)].slice(0,6)}"
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for mode,ctx in (('tv',dict(viewport={'width':1920,'height':1080})),('ph',dict(viewport={'width':390,'height':844},screen={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True))):
        pg=b.new_context(**ctx).new_page();pg.clock.set_fixed_time('2026-12-29T19:30:00Z')
        def route(r):
            u=r.request.url
            if u.startswith(B):return r.continue_()
            l='nhl' if 'nhl' in u else 'nba'
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            if '/scoreboard' in u and ('nba' in u or 'nhl' in u):
                x=copy.deepcopy(D[l]['board']);x['events'].append(D[l]['postEv']);return r.fulfill(json=x)
            if '/scoreboard' in u:return r.fulfill(json={'events':[]})
            if '/summary' in u:return r.fulfill(json=D[l]['post'] if D[l]['postEv']['id'] in u else D[l]['pre'])
            if 'cfb-data' in u:return r.fulfill(json=D[l]['file'])
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(mode+': '+str(e)));over=OF if mode=='tv' else OV
        pg.goto(B+'start.html');pg.wait_for_timeout(700);pg.screenshot(path=out/f'pro-{mode}-start.png',full_page=mode=='ph');print(mode,'menu',pg.locator('.t').count(),pg.inner_text('#nba'),'|',pg.inner_text('#nhl'),pg.evaluate(over))
        for l in D:
            pg.goto(B+f'pro.html?lg={l}');pg.wait_for_timeout(900);pg.screenshot(path=out/f'pro-{mode}-{l}.png',full_page=mode=='ph');print(mode,l,'scores',pg.evaluate(over))
            pg.goto(B+f"pro.html?lg={l}&game={D[l]['postEv']['id']}");pg.wait_for_timeout(900);pg.screenshot(path=out/f'pro-{mode}-{l}-box.png',full_page=mode=='ph');print(mode,l,'box',pg.evaluate('viewList()[view]'),pg.evaluate(over))
            pg.goto(B+f"preview.html?sport={l}&event={D[l]['id']}");pg.wait_for_selector('.odds');pg.wait_for_timeout(400);pg.screenshot(path=out/f'pro-{mode}-{l}-lines.png',full_page=mode=='ph');print(mode,l,pg.inner_text('#title'),pg.evaluate(over))
            pg.locator('#toprops').click();n=pg.locator('.tabs b').count()
            for i in range(1,n):
                pg.locator(f'.tabs b[data-v="{i}"]').click();pg.wait_for_timeout(200);pg.screenshot(path=out/f'pro-{mode}-{l}-p{i}.png');print('   ',pg.inner_text('.tabs .on'),pg.locator('.pt tr').count(),pg.evaluate(over))
            pg.go_back() if False else pg.evaluate('handleBack()');pg.evaluate('handleBack()');pg.wait_for_url('**/pro.html?lg='+l)
    b.close()
print('errors',errs or 'none')
