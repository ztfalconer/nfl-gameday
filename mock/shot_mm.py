"""Screenshots and a remote-control walk of the March Madness pages, using the made-up feed in mm-feed.js.
   python3 mock/shot_mm.py OUTDIR"""
import sys,json,subprocess,re
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
node=lambda js:json.loads(subprocess.check_output(['node','-e',js],cwd=R))
feeds={s:node(f"console.log(JSON.stringify(require('./mock/mm-feed.js').feed('{s}')))") for s in ['before','opening','second','finalfour','over']}
feeds['real2026']=json.loads((R/'mock/real/mm-2026.json').read_text())
picks=node("const F=require('./mock/mm-feed.js');const P=[0,1,2,3,4,5].map(r=>F.RES[r].split(',').map(s=>F.ids(s.split(' ')[0])));const q=P.map(r=>r.slice());for(const [r,g,a] of [[0,4,'BYU'],[0,18,'WIS'],[0,20,'TEX'],[1,10,'TEX'],[1,2,'BYU'],[3,0,'HOU'],[2,0,'HOU'],[4,0,'HOU'],[5,0,'HOU']])q[r][g]=F.ids(a);console.log(JSON.stringify([{name:'Player A',picks:P},{name:'Player B',picks:q}]))")
now={'real2026':'2026-04-07T04:00:00Z','before':'2027-03-16T02:15:00Z','opening':'2027-03-17T01:35:00Z','second':'2027-03-20T23:52:00Z','finalfour':'2027-04-03T17:15:00Z','over':'2027-04-06T04:00:00Z'}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
errs=[]
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def page(stage,who=False,fail=False):
        cx=b.new_context(viewport={'width':1920,'height':1080});pg=cx.new_page();pg.clock.set_fixed_time(now[stage])
        def route(r):
            u=r.request.url
            if u.startswith('file:'):return r.continue_()
            if '/scoreboard' in u:
                if fail:return r.abort()
                d=re.search(r'dates=(\d{8})(?!-)\b',u);ev=feeds[stage]['events']
                return r.fulfill(json={'events':ev})
            if '/summary' in u:return r.fulfill(json={})
            if '.png' in u or '.svg' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(f'{stage}: {e}'))
        if who:pg.add_init_script('window.MM_PICKS='+json.dumps(picks))
        return pg
    for s in feeds:
        pg=page(s);pg.goto((A/'mm.html').as_uri()+('?year=2026' if s=='real2026' else '?year=2027'));pg.wait_for_selector('.g');pg.wait_for_timeout(300);pg.screenshot(path=out/f'mm-{s}.png')
        bad=pg.evaluate("[...document.querySelectorAll('.r b')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)");assert not bad,(s,bad);pg.context.close()
    # remote: open a game, come back to the same box, then another person's bracket, then the sport picker
    pg=page('second',True);pg.goto((A/'mm.html').as_uri()+'?year=2027');pg.wait_for_selector('.g.foc')
    spot=lambda:pg.evaluate("document.querySelector('.foc')?.dataset.g||document.querySelector('.foc')?.textContent")
    assert spot()=='1-1';pg.keyboard.press('ArrowDown');assert spot()=='1-2'
    pg.keyboard.press('Enter');pg.wait_for_url('**/cbb.html**');pg.wait_for_selector('.score');pg.wait_for_timeout(300)
    t=pg.inner_text('#feat');assert 'VCU' in t and 'MSU' in t,t;print('game page title:',pg.inner_text('#title'));pg.screenshot(path=out/'mm-game.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/mm.html**');pg.wait_for_selector('.g.foc');assert spot()=='1-2','back lost its place: %s'%spot()
    for k in ['ArrowUp']*3+['ArrowRight']*2:pg.keyboard.press(k)
    assert 'Player B' in pg.inner_text('.tab.on');pg.wait_for_timeout(200);pg.screenshot(path=out/'mm-picks.png')
    pg.keyboard.press('ArrowDown');[pg.keyboard.press('ArrowRight') for _ in range(3)];print('to the middle:',spot())
    pg.keyboard.press('Escape');pg.wait_for_url('**/start.html**');pg.wait_for_timeout(300);pg.keyboard.press('ArrowLeft');pg.keyboard.press('ArrowLeft');assert 'March Madness' in pg.inner_text('.t.foc'),pg.inner_text('.t.foc');pg.screenshot(path=out/'mm-start.png')
    pg.keyboard.press('Enter');pg.wait_for_url('**/mm.html**');pg.context.close()
    pg=page('second');pg.clock.set_fixed_time('2026-12-29T16:00:00Z');pg.goto((A/'start.html').as_uri());pg.wait_for_timeout(200);assert [x.split('\n')[0] for x in pg.locator('.t').all_inner_texts()]==['NFL','College Basketball','NBA','NHL','Tournaments','Best Prices','Live Bets'];pg.context.close()
    # upcoming tournament game: preview, arrow to the next one, Back to that box
    pg=page('second');pg.goto((A/'mm.html').as_uri()+'?year=2027');pg.wait_for_selector('.g.foc');pg.locator('.n').first.click();pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.match');t=pg.inner_text('#title');assert 'Second Round' in t,t
    u=pg.url;pg.keyboard.press('ArrowRight');pg.wait_for_timeout(400);assert pg.url!=u;pg.screenshot(path=out/'mm-preview.png');pg.keyboard.press('Escape');pg.wait_for_url('**/mm.html**');pg.wait_for_selector('.g.foc');pg.context.close()
    # regular season page: OK on an upcoming game in the strip opens its preview, Back returns
    pg=page('second');pg.goto((A/'cbb.html').as_uri());pg.wait_for_selector('.ch');k=pg.evaluate("games.findIndex(e=>state(e)==='pre')");assert k>=0
    pg.evaluate(f"focIdx={k};renderStrip()");pg.keyboard.press('Enter');pg.wait_for_url('**/preview.html?sport=cbb**');pg.wait_for_selector('.match');pg.keyboard.press('Escape');pg.wait_for_url('**/cbb.html');pg.context.close()
    pg=page('second',fail=True);pg.goto((A/'mm.html').as_uri());pg.wait_for_selector('.none');pg.wait_for_timeout(200);assert 'ESPN' in pg.inner_text('.none');pg.context.close()
    b.close()
print('page errors:',errs or 'none');assert not errs;print('ok')
