"""Screenshots and a remote-control walk of the main page, Tournaments and the playoff bracket, on real ESPN scores saved in mock/real.
   python3 mock/shot_cfp.py OUTDIR"""
import sys,json,copy
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
now26,y25,cfb=rd('cfp-2026'),rd('cfp-2025'),rd('cfb-now')
live=copy.deepcopy(now26)   # made-up: Fiesta Bowl in progress
f=next(e for e in live['events'] if 'Fiesta' in e['competitions'][0]['notes'][0]['headline']);f['status']['type'].update(state='in',shortDetail='7:42 - 3rd');f['competitions'][0]['competitors'][0]['score']='17';f['competitions'][0]['competitors'][1]['score']='20'
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
errs=[]
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def page(feed,when='2026-12-29T17:00:00Z',vp=(1920,1080)):
        pg=b.new_context(viewport={'width':vp[0],'height':vp[1]}).new_page();pg.clock.set_fixed_time(when)
        def route(r):
            u=r.request.url
            if u.startswith('file:'):return r.continue_()
            if 'college-football/scoreboard' in u:return r.fulfill(json=feed if 'week=999' in u else cfb)
            if '/scoreboard' in u:return r.fulfill(json={'events':[],'week':{'number':17}})
            if '/summary' in u:return r.fulfill(json={})
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)));return pg
    for n,d,y in [('now',now26,2026),('live',live,2026),('done',y25,2025)]:
        pg=page(d);pg.goto((A/'cfp.html').as_uri()+f'?year={y}');pg.wait_for_selector('.g');pg.wait_for_timeout(400);pg.screenshot(path=out/f'cfp-{n}.png')
        bad=pg.evaluate("[...document.querySelectorAll('.r b,.up span,.n')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)");assert not bad,(n,bad)
        over=pg.evaluate("""()=>{const L=[...document.querySelectorAll('.g,.up,.dn,.top,.next,.win')].map(e=>[e,e.getBoundingClientRect()]).filter(x=>x[1].width);const o=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const[a,A]=L[i],[b,B]=L[j];if(a.contains(b)||b.contains(a))continue;if(a.className==='up'||a.className==='dn'||b.className==='up'||b.className==='dn'){const t=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()};const x=/^(up|dn)$/.test(a.className)?t(a):A,y=/^(up|dn)$/.test(b.className)?t(b):B;if(x.left<y.right-2&&y.left<x.right-2&&x.top<y.bottom-2&&y.top<x.bottom-2)o.push([a.textContent.trim().slice(0,30)||a.className,b.textContent.trim().slice(0,30)||b.className])}else if(A.left<B.right-2&&B.left<A.right-2&&A.top<B.bottom-2&&B.top<A.bottom-2)o.push([a.className,b.className,b.textContent.trim().slice(0,30)])}return o}""");print(n,'overlaps:',over)
        pg.context.close()
    pg=page(now26);pg.goto((A/'start.html').as_uri());pg.wait_for_timeout(400);pg.screenshot(path=out/'home.png')
    pg.keyboard.press('ArrowRight');pg.keyboard.press('ArrowRight');assert 'Tournaments' in pg.inner_text('.t.foc');pg.keyboard.press('Enter');pg.wait_for_url('**tournaments=1');pg.wait_for_timeout(400);pg.screenshot(path=out/'tournaments.png')
    print([x.replace('\n',' | ') for x in pg.locator('.t').all_inner_texts()])
    pg.keyboard.press('Enter');pg.wait_for_url('**/cfp.html');pg.wait_for_selector('.g.foc');spot=lambda:pg.get_attribute('.g.foc','data-g');assert spot()=='1-2',spot()
    pg.keyboard.press('ArrowDown');assert spot()=='1-3';pg.keyboard.press('ArrowRight');assert spot()=='0-3';pg.keyboard.press('Enter');pg.wait_for_url('**/cfb.html**');pg.wait_for_selector('.score');pg.wait_for_timeout(300)
    print('game page:',pg.inner_text('#title'));assert 'IOWA' in pg.inner_text('#feat').upper();pg.screenshot(path=out/'cfp-game.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/cfp.html**');pg.wait_for_selector('.g.foc');assert spot()=='0-3',spot()
    pg.keyboard.press('Escape');pg.wait_for_url('**tournaments=1');pg.keyboard.press('Escape');pg.wait_for_url('**/start.html');pg.wait_for_timeout(200);assert 'Tournaments' in pg.inner_text('.t.foc')
    pg.context.close()
    pg=page(now26);pg.goto((A/'cfp.html').as_uri()+'?year=2026');pg.wait_for_selector('.g');pg.add_style_tag(content='body{font-family:"Liberation Sans",Arial!important}');pg.wait_for_timeout(300)   # PC fonts run wider than the TV's
    bad=pg.evaluate("[...document.querySelectorAll('.r b,.up span,.n')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)");assert not bad,bad;pg.context.close();b.close()
print('page errors:',errs or 'none');assert not errs;print('ok')
