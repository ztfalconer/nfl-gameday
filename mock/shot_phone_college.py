"""Phone (portrait) check of the sport picker, Tournaments, basketball page and game preview. python3 mock/shot_phone_college.py OUTDIR"""
import sys,json,threading,http.server,functools,shutil,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
S=Path(tempfile.mkdtemp())/'app';shutil.copytree(R/'app/src/main/assets',S);[shutil.copy(R/'web'/f,S) for f in ('phone.css','phone-icon.png')];(S/'web.js').write_text((S/'web.js').read_text()+(R/'web/phone.js').read_text())
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(S.parent)));threading.Thread(target=srv.serve_forever,daemon=True).start();B=f'http://127.0.0.1:{srv.server_port}/app/'
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
src=(R/'mock/shot_cfp.py').read_text();ns={'R':R,'json':json};exec(src[src.index('ld=lambda'):src.index('OF=')],ns)
board={'events':rd('cfp-2026')['events']};odds=rd('cfb-odds');summ=ns['summ'];errs=[]
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
OV="()=>{const W=innerWidth,o=[];if(document.documentElement.scrollWidth>W+1)o.push('page '+document.documentElement.scrollWidth);document.querySelectorAll('.t,.t *,.p,.p *,.match *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>W+1||r.left<-1))o.push(e.tagName+'.'+e.className+' '+Math.round(r.right))});return [...new Set(o)].slice(0,8)}"
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_context(viewport={'width':390,'height':844},screen={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True).new_page();pg.clock.set_fixed_time('2026-12-29T17:00:00Z')
    def route(r):
        u=r.request.url
        if u.startswith(B):return r.continue_()
        if 'scoreboard' in u:return r.fulfill(json=board)
        if 'summary' in u:return r.fulfill(json=summ if '401874299' in u else {})
        if 'cfb-data' in u:return r.fulfill(json=odds)
        if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)))
    for n,u in [('home','start.html'),('tour','start.html?tournaments=1'),('preview','preview.html?sport=cfb&cfp=2026&event=401874299')]:
        pg.goto(B+u);pg.wait_for_timeout(900);pg.screenshot(path=out/f'ph-{n}.png',full_page=True);print(n,pg.evaluate(OV))
    pg.locator('#toprops').tap()
    for v in (1,3,4):
        pg.locator(f'.tabs b[data-v="{v}"]').tap();pg.wait_for_timeout(300);pg.screenshot(path=out/f'ph-props{v}.png');print('props',v,[x for x in pg.evaluate(OV) if 'tabs' not in x])
    pg.locator('.tabs b[data-v="0"]').tap();pg.wait_for_selector('.odds')
    pg.goto(B+'cfb.html');pg.wait_for_selector('.ch');pg.wait_for_timeout(500)
    k=pg.evaluate("games.findIndex(e=>state(e)==='pre'&&comp(e).competitors.every(t=>+t.id>0))");pg.locator('#strip .ch').nth(k).tap();pg.wait_for_timeout(700);print('upcoming game opens:',pg.url.split('/')[-1])
    b.close()
print('errors',errs or 'none')
