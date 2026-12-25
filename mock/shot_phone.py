"""Drive the phone version with mock ESPN data. Build the site folder first:
   mkdir -p /tmp/site && cp -r app/src/main/assets/. /tmp/site/ && cp web/phone.css web/phone-icon.png /tmp/site/ && cat web/phone.js >> /tmp/site/web.js
   MOCKDATA=data.json python3 mock/shot_phone.py OUTDIR"""
import json, sys, re, os, threading, http.server, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
src=(Path(__file__).parent/'shot.py').read_text().split("\nhtml = ")[0]; exec(src)
P=Path('/tmp/probe'); O=Path(sys.argv[1]); O.mkdir(exist_ok=True,parents=True)
W=int(os.environ.get('W',390))
data=open(os.environ.get('MOCKDATA',str(Path(__file__).parent/'data.json'))).read()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='/tmp/site')); threading.Thread(target=srv.serve_forever,daemon=True).start()
B=f'http://127.0.0.1:{srv.server_port}/'
states={}
if (P/'sb-all.json').exists(): states={e['id']:e['status']['type']['state'] for e in json.load(open(P/'sb-all.json'))['events']}
def route(r):
    u=r.request.url
    if u.startswith(B): return r.continue_()
    if 'college' in u and 'teamlogos' not in u:
        if 'scoreboard' in u: return r.fulfill(path=P/'sb-all.json',content_type='application/json')
        m=re.search(r'summary\?event=(\d+)',u)
        if m: return r.fulfill(path=P/f"sum-{states.get(m.group(1),'post')}.json",content_type='application/json')
        m=re.search(r'/teams/(\d+)/schedule',u)
        if m: return r.fulfill(path=P/f'sched-{m.group(1)}.json',content_type='application/json')
    if 'scoreboard' in u and '.png' not in u: return r.fulfill(json=scoreboard)
    if 'raw.githubusercontent.com' in u: return r.fulfill(body=data,content_type='application/json')
    if 'api.github.com' in u: return r.fulfill(json={'name':'NFL Gameday (build 8)'})
    if 'summary' in u: return r.fulfill(json=summary)
    m=re.search(r'/(\w+)\.png',u)
    if m: return r.fulfill(body=logo_svg(m.group(1)[:4]),content_type='image/svg+xml')
    return r.abort()
bad=[]
CHECK="""()=>{const W=innerWidth,out=[];if(document.documentElement.scrollWidth>W+1)out.push('page wider than screen '+document.documentElement.scrollWidth);
 const vis=e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'};
 const scr=e=>{for(let p=e;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll')return true}return false};
 document.querySelectorAll('#stage *').forEach(e=>{if(!vis(e))return;const r=e.getBoundingClientRect();if((r.right>W+1||r.left<-1)&&!scr(e))out.push('off-screen '+e.tagName+'.'+e.className+' '+Math.round(r.right));
  if(!e.children.length&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<11)out.push('tiny '+e.className+' '+getComputedStyle(e).fontSize)
  if(!e.children.length&&e.textContent.trim()&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).overflowX==='hidden')out.push('clipped "'+e.textContent.trim().slice(0,40)+'"')});return [...new Set(out)].slice(0,8)}"""
with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={'width':W,'height':844 if W>=390 else 667},screen={'width':W,'height':844 if W>=390 else 667},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=cx.new_page(); pg.route('**/*',route)
    pg.on('pageerror',lambda e:bad.append('pageerror '+str(e))); pg.on('console',lambda m:bad.append('console '+m.text) if m.type in('error','warning') else None)
    n=[0]
    def shot(name,full=True):
        pg.wait_for_timeout(700); n[0]+=1
        for x in pg.evaluate(CHECK): bad.append(f'{name}: {x}')
        pg.screenshot(path=str(O/f'{n[0]:02d}-{name}.png'),full_page=full)
    tap=lambda s,i=0: pg.locator(s).nth(i).tap()
    pg.goto(B+'start.html'); shot('start')
    tap('.t'); pg.wait_for_timeout(1200); shot('home')
    tap('#phnav button',1); shot('scores')
    tap('#phtabs button',1); shot('box'); tap('#phtabs button',3) ; shot('tab3')
    pg.locator('#phtabs button',has_text='Bets').last.tap(); shot('bets')
    tap('.phseg button',1); shot('bets-value',False)
    tap('.legs .leg',0); shot('detail'); tap('#phback'); pg.wait_for_timeout(400); print('after detail back:',pg.evaluate("[Screens.current()?.kind,Screens.current()?.sel]"))
    tap('#phback'); pg.wait_for_timeout(300); print('then:',pg.evaluate("[Screens.current()?.kind||null,viewList()[view]]"))
    pg.locator('#phtabs button',has_text='DET season').tap(); shot('team')
    tap('#phnav button',2); shot('parlays'); tap('.phlinks button',1); shot('daily'); tap('.phlinks button',2); shot('perf'); tap('.phlinks button',3); shot('method')
    tap('#phnav button',3); shot('tracker')
    tap('#phnav button',0); tap('.ht',5); shot('teams'); tap('.tt',3); shot('team-buf',False); tap('#phback'); pg.wait_for_timeout(300); print('back to teams:',pg.evaluate("document.querySelector('.hm-title')?.textContent"))
    tap('#phback'); tap('.ht',6); shot('games'); tap('.gt',0); pg.wait_for_timeout(400); print('matchup:',pg.evaluate("Screens.current()?.kind")); pg.go_back(); pg.wait_for_timeout(500); print('phone back:',pg.url.split('/')[-1],pg.evaluate("document.querySelector('.hm-title')?.textContent"))
    tap('#phnav button',1); pg.wait_for_timeout(300); tap('#grid .g',7); shot('tap-game',False); print('featured:',pg.evaluate("[featId,pinned,view]"))
    if states:
        for s in ('cbb','cfb'):
            pg.goto(B+s+'.html'); pg.wait_for_timeout(1200); shot(s); 
            if pg.locator('#phtabs button').count()>1: tap('#phtabs button',1); shot(s+'-box')
    # a real upcoming game (V2 bet detail) and a live bet tracker
    pg.goto(B+'index.html'); pg.wait_for_timeout(900)
    pg.evaluate("(()=>{const s=Screens.data().slate[0];const e=events[0];const {a,h}=teams(e);e.id=s.id;featId=s.id;a.team.abbreviation=s.away;h.team.abbreviation=s.home;Screens.data().pregame={...Screens.data().pregame,[s.id]:s.top.prob}})()")
    pg.evaluate("document.querySelector('#phnav [data-n=scores]').click()"); pg.wait_for_timeout(300)
    pg.locator('#phtabs button',has_text='Bets').last.tap(); shot('real-bets')
    k=pg.evaluate("Screens.current().legs.findIndex(l=>l.detail)"); print('leg with detail',k); tap('.legs .leg',max(k,0)); shot('real-detail'); tap('#phback')
    pg.evaluate("renderStrip()"); pg.wait_for_timeout(500); print(pg.evaluate("viewList()")); pg.locator('#phtabs button',has_text='Live bets').tap(); shot('live-bets')
    # sideways: the full TV board returns
    pg.goto(B+'index.html'); pg.wait_for_timeout(800); print('phone class upright:',pg.evaluate("document.documentElement.className"))
    pg.set_viewport_size({'width':844,'height':W}); pg.wait_for_timeout(700); print('sideways:',pg.evaluate("[document.documentElement.className,document.querySelector('meta[name=viewport]').content]"))
    b.close()
print('\n'.join(dict.fromkeys(bad)) or 'no layout problems')
