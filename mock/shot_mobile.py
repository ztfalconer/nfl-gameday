"""Every page of the website on a phone held upright, on saved real data. python3 mock/shot_mobile.py OUTDIR [WIDTH] [PRICEDIR]
   Reports anything wider than the screen, cut off, overlapping the edge, or smaller than 11px."""
import sys,json,re,copy,subprocess,tempfile,shutil,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);W=int(sys.argv[2]) if len(sys.argv)>2 else 390;PX=Path(sys.argv[3] if len(sys.argv)>3 else '/tmp/px')
S=Path(tempfile.mkdtemp())/'app';shutil.copytree(R/'app/src/main/assets',S);[shutil.copy(R/'web'/f,S) for f in ('phone.css','phone-icon.png')];(S/'web.js').write_text((S/'web.js').read_text()+(R/'web/phone.js').read_text())
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(S.parent)));threading.Thread(target=srv.serve_forever,daemon=True).start();B=f'http://127.0.0.1:{srv.server_port}/app/'
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
F={k:json.loads((PX/f'{k}.json').read_text()) for k in ('cfb','cbb','nfl','nba','nhl')}
src=(R/'mock/shot_cfp.py').read_text();ns={'R':R,'json':json};exec(src[src.index('ld=lambda'):src.index('OF=')],ns);summ=ns['summ']
src=(R/'mock/shot_po.py').read_text();po={'rd':rd,'json':json,'copy':copy,'re':re};exec(src[src.index('full=rd'):src.index('svg=')],po);PO=po['stages']
mm={s:json.loads(subprocess.check_output(['node','-e',f"console.log(JSON.stringify(require('./mock/mm-feed.js').feed('{s}')))"],cwd=R)) for s in ('before','opening','second','finalfour','over')}
pro={l:rd(f'pro-{l}') for l in ('nba','nhl')}
def logo(u):
    t=re.search(r'/(\w+)\.png',u);t=t[1][:4] if t else '';return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/><text x="50" y="60" font-size="30" text-anchor="middle" fill="#fff" font-family="Arial">{t}</text></svg>'
CHECK="""()=>{const W=innerWidth,out=[];if(document.documentElement.scrollWidth>W+1)out.push('PAGE '+document.documentElement.scrollWidth);
 const vis=e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'};
 const scr=e=>{for(let p=e;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll')return true}return false};
 document.querySelectorAll('body *').forEach(e=>{if(!vis(e)||e.closest('svg'))return;const r=e.getBoundingClientRect(),z=innerWidth/visualViewport.width;if((r.right>W+1||r.left<-1)&&!scr(e))out.push('off '+e.tagName+'.'+e.className+' '+Math.round(r.right));
  if(!e.children.length&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)*screen.width/innerWidth<11)out.push('tiny '+e.className+' '+(parseFloat(getComputedStyle(e).fontSize)*screen.width/innerWidth).toFixed(1));
  if(!e.children.length&&e.textContent.trim()&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).overflowX==='hidden')out.push('cut "'+e.textContent.trim().slice(0,30)+'"')});document.querySelectorAll('.props .p,.who .p,#list').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)out.push('TABLE wider '+(e.scrollWidth-e.clientWidth))});return [...new Set(out)].slice(0,9)}"""
errs=[];ST={}
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_context(viewport={'width':W,'height':844},screen={'width':W,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True).new_page()
    def route(r):
        u=r.request.url
        if u.startswith(B):return r.continue_()
        if '.png' in u:return r.fulfill(body=logo(u),content_type='image/svg+xml')
        if 'cfb-data' in u:
            k=re.search(r'/(\w+)\.json',u)[1];return r.fulfill(json=F.get(k,{}))
        if 'data/data.json' in u and Path('/tmp/data.json').exists():return r.fulfill(path='/tmp/data.json',content_type='application/json')
        l='nhl' if 'nhl' in u else 'nba' if '/nba' in u else None
        if '/summary' in u:
            if l:return r.fulfill(json=pro[l]['post'] if pro[l]['postEv']['id'] in u else pro[l]['pre'])
            i=re.search(r'event=(\d+)',u)[1];s=ST.get('sport');e=F.get(s,{}).get('ev',{}).get(i) if s else None
            if '401874299' in u:return r.fulfill(json=summ)
            return r.fulfill(json={})
        if 'standings' in u:return r.fulfill(json=rd(f"nfl-standings-{ST.get('y',2026)}"))
        if 'nfl/scoreboard' in u:
            m=re.search(r'seasontype=3&week=(\d)',u);ev,y=PO[ST.get('po','projected')]
            if m:return r.fulfill(json={'season':{'year':y,'type':3},'week':{'number':int(m[1])},'events':[e for e in ev if str(e['week']['number'])==m[1]]})
            return r.fulfill(json={'events':[],'week':{'number':17}})
        if 'college-football/scoreboard' in u:return r.fulfill(json=rd('cfp-2025' if ST.get('done') else 'cfp-2026') if 'week=999' in u else rd('cfb-now'))
        if 'college-basketball/scoreboard' in u:return r.fulfill(json=mm[ST.get('mm','second')])
        if '/scoreboard' in u and l:
            x=copy.deepcopy(pro[l]['board']);x['events'].append(pro[l]['postEv']);return r.fulfill(json=x)
        return r.abort()
    pg.add_init_script("addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='body,button{font-family:\"Liberation Sans\",Arial!important}';document.head.appendChild(s)})")   # an iPhone has none of our narrow fonts, so it uses Arial
    pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(pg.url.split('/')[-1]+': '+str(e)))
    def go(n,u,when='2026-12-29T19:30:00Z',**st):
        ST.clear();ST.update(st);pg.clock.set_fixed_time(when);pg.goto(B+u);pg.wait_for_timeout(900);snap(n)
    def snap(n):pg.screenshot(path=out/f'{n}.png',full_page=True);print(n,'',pg.evaluate('innerWidth'),pg.evaluate(CHECK) or 'ok',flush=True)
    go('start','start.html');go('tour','start.html?tournaments=1')
    go('cfp','cfp.html?year=2026');[(pg.locator(f'#phbr [data-r="{i}"]').tap(),pg.wait_for_timeout(150),snap(f'cfp-r{i}')) for i in (0,2,3)];go('cfp-done','cfp.html?year=2025',done=1)
    go('mm','mm.html?year=2027','2027-03-20T23:52:00Z',mm='second');[(pg.locator(f'#phbr [data-r="{i}"]').tap(),pg.wait_for_timeout(150),snap(f'mm-r{i}')) for i in (0,2,3,4,5)];go('mm-ff','mm.html?year=2027','2027-04-03T17:15:00Z',mm='finalfour')
    go('po','playoffs.html?year=2026');[(pg.locator(f'#phbr [data-r="{i}"]').tap(),pg.wait_for_timeout(150),snap(f'po-r{i}')) for i in ('d','c','sb')];go('po-div','playoffs.html?year=2025','2026-01-17T17:00:00Z',po='divisional',y=2025)
    go('mm-open','mm.html?year=2027','2027-03-17T01:35:00Z',mm='opening');go('mm-over','mm.html?year=2027','2027-04-06T04:00:00Z',mm='over')
    go('nfl','index.html');go('cfb','cfb.html');go('cbb','cbb.html','2027-03-20T23:52:00Z')
    for l in pro:go(l,f'pro.html?lg={l}');go(l+'-box',f"pro.html?lg={l}&game={pro[l]['postEv']['id']}")
    BIG=lambda k:max(F[k]['props'],key=lambda i:len(F[k]['props'][i]['list']))
    for k in F:
        i=pro[k]['id'] if k in pro else '401874299' if k=='cfb' else BIG(k)
        go(f'pv-{k}',f'preview.html?sport={k}&event={i}'+('&cfp=2026' if k=='cfb' else ''),sport=k)
        if k=='cfb':go('pv-cfb2',f'preview.html?sport=cfb&event={BIG(k)}',sport=k)
        if not pg.locator('#toprops').count():print('  no props link');continue
        pg.locator('#toprops').tap()
        for v in range(1,pg.locator('.tabs b').count()):pg.locator(f'.tabs b[data-v="{v}"]').tap();pg.wait_for_timeout(200);snap(f'pv-{k}-{v}')
        if pg.locator('.tgs').count():pg.locator('.tgs b').nth(1).tap();pg.wait_for_timeout(100);snap(f'pv-{k}-first')
    # taps: a game opens, Back returns to the same round and box; sideways shows the full board
    for u,k,st in (('cfp.html?year=2026','1-2',{}),('playoffs.html?year=2026','nw2',{}),('mm.html?year=2027','1-13',{'mm':'second'})):
        ST.clear();ST.update(st);pg.clock.set_fixed_time('2027-03-20T23:52:00Z' if st else '2026-12-29T19:30:00Z');pg.goto(B+u);pg.wait_for_selector('#phbr .bkc');pg.locator(f'#phbr [data-g="{k}"]').tap();pg.wait_for_url(re.compile('preview|cbb'));at=pg.url.split('/')[-1][:60];pg.evaluate('handleBack()');pg.wait_for_url('**/'+u.split('?')[0]+'**');pg.wait_for_selector(f'#phbr [data-g="{k}"]');pg.wait_for_timeout(300)
        r=pg.evaluate(f"(()=>{{const r=document.querySelector('#phbr [data-g=\"{k}\"]').getBoundingClientRect();return r.top>40&&r.bottom<innerHeight-50}})()");print('tap',k,'->',at,'| back in view:',r);assert r
        pg.set_viewport_size({'width':874,'height':402});pg.wait_for_timeout(500);assert not pg.evaluate("document.documentElement.classList.contains('phone')");pg.screenshot(path=out/f'side-{u[:3]}.png');pg.set_viewport_size({'width':W,'height':844});pg.wait_for_timeout(400);assert pg.evaluate("document.documentElement.classList.contains('phone')")
    if (S/'best.html').exists():go('best','best.html')
    b.close()
print('errors',errs or 'none')
