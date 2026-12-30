"""NFL playoffs page: screenshots at each stage and a remote-control walk, on real 2025 scores and Dec 29 2026 standings. python3 mock/shot_po.py OUTDIR"""
import sys,json,copy,re
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
full=rd('nfl-2025')['events'];nt=lambda e:e['competitions'][0]['notes'][0]['headline']
def pre(e):
    e=copy.deepcopy(e);e['status']['type'].update(state='pre',shortDetail='');[c.update(score='0',winner=None) for c in e['competitions'][0]['competitors']];e['competitions'][0]['odds']=[{'details':'BUF -1.5','overUnder':51.5}];return e
def live(e,a,h):
    e=copy.deepcopy(e);e['status']['type'].update(state='in',shortDetail='6:42 - 3rd');[c.update(score=str(h if c['homeAway']=='home' else a),winner=None) for c in e['competitions'][0]['competitors']];return e
wc=[e for e in full if 'Wild Card' in nt(e)];dv=[e for e in full if 'Divisional' in nt(e)]
stages={'projected':([],2026),'wildcard':([live(wc[0],20,17)]+[pre(e) for e in wc[1:]],2025),'divisional':(wc+[pre(e) for e in dv],2025),'done':(full,2025),'superbowl':([e for e in full if 'Super' not in nt(e)]+[pre(full[-1])],2026)}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
OVER="""()=>{const t=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()},L=[...document.querySelectorAll('.g,.up,.dn,.top,.next,.win,.conf,.bye,.hunt')].map(e=>[e,/^(up|dn|conf)/.test(e.className)?t(e):e.getBoundingClientRect()]).filter(x=>x[1].width),o=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const[a,A]=L[i],[b,B]=L[j];if(a.contains(b)||b.contains(a))continue;if(A.left<B.right-2&&B.left<A.right-2&&A.top<B.bottom-2&&B.top<A.bottom-2)o.push([a.className+':'+a.textContent.trim().slice(0,24),b.className+':'+b.textContent.trim().slice(0,24)])}
 document.querySelectorAll('.r b,.up span,.hunt div').forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)o.push('cut '+e.textContent)});return o}"""
bk=lambda s,p1,p2,ma,mh,t:{'sp':{'a':[s,p1],'h':[-s,p2]},'ml':{'a':ma,'h':mh},'tot':{'o':[t,-110],'u':[t,-110]}}
nflodds={'games':{dv[0]['id']:{'draftkings':bk(1.5,-110,-110,105,-125,46.5),'fanduel':bk(1.5,-105,-115,108,-126,46.5)}},'oddsAt':'2026-01-17T15:00:00Z','props':{dv[0]['id']:{'at':'2026-01-17T15:00:00Z','list':rd('nfl-props')}}}   # made-up lines; props are saved regular-season prices
OF="()=>[...document.querySelectorAll('.p,.stack,.match,.tm')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight,e.textContent.trim().slice(0,30)])"
errs=[]
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def page(stage):
        ev,y=stages[stage];pg=b.new_context(viewport={'width':1920,'height':1080}).new_page();pg.clock.set_fixed_time('2026-12-29T17:00:00Z' if y==2026 else '2026-01-17T17:00:00Z')
        def route(r):
            u=r.request.url
            if u.startswith('file:'):return r.continue_()
            m=re.search(r'nfl/scoreboard\?seasontype=3&week=(\d)',u)
            if m:return r.fulfill(json={'season':{'year':y,'type':3},'week':{'number':int(m[1])},'events':[e for e in ev if str(e['week']['number'])==m[1]]})
            if 'standings' in u:return r.fulfill(json=rd(f'nfl-standings-{2025 if stage=="superbowl" else y}'))
            if 'data/data.json' in u:return r.fulfill(path='/tmp/data.json',content_type='application/json') if Path('/tmp/data.json').exists() else r.abort()
            if 'cfb-data' in u:return r.fulfill(json=nflodds)
            if '/scoreboard' in u:return r.fulfill(json={'events':[],'week':{'number':16}})
            if '/summary' in u:return r.fulfill(json={})
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(stage+': '+str(e)));return pg
    for s in stages:
        pg=page(s);pg.goto((A/'playoffs.html').as_uri()+f'?year={stages[s][1]}');pg.wait_for_selector('.g');pg.wait_for_timeout(300);pg.screenshot(path=out/f'po-{s}.png');print(s,pg.evaluate(OVER))
        pg.add_style_tag(content='body{font-family:"Liberation Sans",Arial!important}');pg.wait_for_timeout(150);print('  pc font',pg.evaluate(OVER));pg.context.close()
    pg=page('divisional');pg.goto((A/'start.html').as_uri()+'?tournaments=1');pg.wait_for_timeout(500);pg.locator('.t[data-k=po]').click() if False else None
    print('tile:',pg.inner_text('#po'));pg.evaluate("location.href='playoffs.html'");pg.wait_for_url('**/playoffs.html');pg.wait_for_selector('.g.foc');spot=lambda:pg.get_attribute('.g.foc','data-g')
    s0=spot();pg.keyboard.press('Enter');pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.odds');pg.wait_for_timeout(400);pg.screenshot(path=out/'po-lines.png');print('upcoming',s0,'opens',pg.inner_text('#title'),pg.evaluate(OF))
    pg.keyboard.press('ArrowDown');pg.wait_for_selector('.lm');pg.keyboard.press('ArrowDown');pg.wait_for_selector('.pt');pg.wait_for_timeout(300);pg.screenshot(path=out/'po-props.png');print('  props',pg.locator('.pt tr').count(),pg.evaluate(OF));pg.keyboard.press('Escape');pg.wait_for_selector('.odds')
    pg.keyboard.press('Enter');pg.wait_for_url('**/index.html**');pg.wait_for_timeout(700);print('  OK then opens',pg.evaluate("viewList()[view]"));pg.keyboard.press('Escape')
    pg.wait_for_url('**/playoffs.html**');pg.wait_for_selector('.g.foc');assert spot()==s0,spot()
    pg.keyboard.press('ArrowLeft') if s0[0]=='a' else pg.keyboard.press('ArrowRight');k=spot();pg.keyboard.press('Enter');pg.wait_for_url('**/index.html**week=1**');pg.wait_for_timeout(900);print('finished',k,'opens',pg.evaluate("[viewList()[view],featEv()?.shortName]"));pg.screenshot(path=out/'po-final.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/playoffs.html**');pg.wait_for_selector('.g.foc');assert spot()==k;pg.keyboard.press('Escape');pg.wait_for_url('**tournaments=1');pg.context.close()
    pg=page('projected');pg.goto((A/'start.html').as_uri()+'?tournaments=1');pg.wait_for_timeout(600);print('tile now:',pg.inner_text('#po'))
    pg.goto((A/'playoffs.html').as_uri());pg.wait_for_selector('.g.foc');pg.locator('[data-g=nw2]').click();pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.odds');pg.wait_for_timeout(400);pg.screenshot(path=out/'po-estimate.png');print('unscheduled opens',pg.inner_text('#title'),pg.evaluate(OF))
    pg.add_style_tag(content='body{font-family:"Liberation Sans",Arial!important}');pg.wait_for_timeout(150);print('  pc font',pg.evaluate(OF));u=pg.url;pg.keyboard.press('ArrowRight');pg.wait_for_timeout(600);assert pg.url!=u;pg.keyboard.press('Escape');pg.wait_for_url('**/playoffs.html**');pg.wait_for_selector('.g.foc');print('  back to',pg.get_attribute('.g.foc','data-g'))
    pg.goto((A/'index.html').as_uri());pg.wait_for_timeout(500);assert pg.evaluate("Home.isOpen()");pg.context.close();b.close()   # the regular NFL page still starts on its menu
print('page errors:',errs or 'none');assert not errs;print('ok')
