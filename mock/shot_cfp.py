"""Screenshots and a remote-control walk of the main page, Tournaments and the playoff bracket, on real ESPN scores saved in mock/real.
   python3 mock/shot_cfp.py OUTDIR"""
import sys,json,copy
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
rd=lambda n:json.loads((R/f'mock/real/{n}.json').read_text())
now26,y25,cfb=rd('cfp-2026'),rd('cfp-2025'),rd('cfb-now')
odds=json.loads((R/'mock/real/cfb-odds.json').read_text())
for e in now26['events']:
    if 'Quarterfinal' in e['competitions'][0]['notes'][0]['headline']:e['competitions'][0]['odds']=[{'details':'UTAH -1.5','overUnder':61.5}]
# shape of ESPN's pregame summary for Miami v Utah, as returned Dec 29 2026
ld=lambda L:[{'name':k,'leaders':[{'displayValue':d,'mainStat':{'value':v},'athlete':{'shortName':n,'position':{'abbreviation':p}}}]} for k,v,n,p,d in L]
stt=lambda V:[{'name':k,'displayValue':v} for k,v in zip(['totalPointsPerGame','yardsPerGame','passingYardsPerGame','rushingYardsPerGame','totalPointsPerGameAllowed','yardsPerGameAllowed','passingYardsPerGameAllowed','rushingYardsPerGameAllowed'],V)]
summ={'pickcenter':[{'provider':{'name':'DraftKings'},'spread':-1.5,'overUnder':61.5,'pointSpread':{'home':{'close':{'line':'-1.5','odds':'+100'},'open':{'line':'+2.5','odds':'-115'}},'away':{'close':{'line':'+1.5','odds':'-120'},'open':{'line':'-2.5','odds':'-105'}}},'moneyline':{'home':{'close':{'odds':'-110'}},'away':{'close':{'odds':'-110'}}},'total':{'over':{'close':{'line':'o61.5','odds':'-105'},'open':{'line':'o59.5'}},'under':{'close':{'line':'u61.5','odds':'-115'}}}}],
 'predictor':{'homeTeam':{'id':'254','gameProjection':'50.1'}},'boxscore':{'teams':[{'team':{'id':'2390'},'statistics':stt(['41.4','489.1','326.0','163.1','21.1','310.2','229.9','80.3'])},{'team':{'id':'254'},'statistics':stt(['38.7','476.0','275.2','200.8','20.3','345.9','232.7','113.2'])}]},
 'leaders':[{'team':{'id':'254'},'leaders':ld([('passingYards','3,329','D. Dampier','QB','33 TD'),('rushingYards','802','W. Parker','RB','9 TD'),('receivingYards','1,096','B. Pegan','WR','13 TD')])},{'team':{'id':'2390'},'leaders':ld([('passingYards','4,330','D. Mensah','QB','38 TD'),('rushingYards','744','M. Fletcher Jr.','RB','16 TD'),('receivingYards','1,269','M. Toney','WR','13 TD')])}]}
OF="()=>{const o=[];document.querySelectorAll('.p,.stack,.match,.tm,.n').forEach(e=>{if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)o.push([e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight,e.textContent.trim().slice(0,30)])});return o}"
PCF='body{font-family:"Liberation Sans",Arial!important}'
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
            if '/summary' in u:return r.fulfill(json=summ if '401874299' in u else {})
            if 'cfb-data' in u:return r.fulfill(json=odds)
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)));return pg
    for n,d,y in [('now',now26,2026),('live',live,2026),('done',y25,2025)]:
        pg=page(d);pg.goto((A/'cfp.html').as_uri()+f'?year={y}');pg.wait_for_selector('.g');pg.wait_for_timeout(400);pg.screenshot(path=out/f'cfp-{n}.png')
        bad=pg.evaluate("[...document.querySelectorAll('.r b,.up span,.n')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)");assert not bad,(n,bad)
        over=pg.evaluate("""()=>{const L=[...document.querySelectorAll('.g,.up,.dn,.top,.next,.win')].map(e=>[e,e.getBoundingClientRect()]).filter(x=>x[1].width);const o=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const[a,A]=L[i],[b,B]=L[j];if(a.contains(b)||b.contains(a))continue;if(a.className==='up'||a.className==='dn'||b.className==='up'||b.className==='dn'){const t=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()};const x=/^(up|dn)$/.test(a.className)?t(a):A,y=/^(up|dn)$/.test(b.className)?t(b):B;if(x.left<y.right-2&&y.left<x.right-2&&x.top<y.bottom-2&&y.top<x.bottom-2)o.push([a.textContent.trim().slice(0,30)||a.className,b.textContent.trim().slice(0,30)||b.className])}else if(A.left<B.right-2&&B.left<A.right-2&&A.top<B.bottom-2&&B.top<A.bottom-2)o.push([a.className,b.className,b.textContent.trim().slice(0,30)])}return o}""");print(n,'overlaps:',over)
        pg.context.close()
    pg=page(now26);pg.goto((A/'start.html').as_uri());pg.wait_for_timeout(400);pg.screenshot(path=out/'home.png')
    [pg.keyboard.press('ArrowRight') for _ in range(4)];assert 'Tournaments' in pg.inner_text('.t.foc');pg.keyboard.press('Enter');pg.wait_for_url('**tournaments=1');pg.wait_for_timeout(400);pg.screenshot(path=out/'tournaments.png')
    print([x.replace('\n',' | ') for x in pg.locator('.t').all_inner_texts()])
    pg.keyboard.press('Enter');pg.wait_for_url('**/cfp.html');pg.wait_for_selector('.g.foc');spot=lambda:pg.get_attribute('.g.foc','data-g');assert spot()=='1-2',spot()
    pg.keyboard.press('ArrowDown');assert spot()=='1-3';pg.keyboard.press('ArrowRight');assert spot()=='0-3';pg.keyboard.press('Enter');pg.wait_for_url('**/cfb.html**');pg.wait_for_selector('.score');pg.wait_for_timeout(300)
    print('game page:',pg.inner_text('#title'));assert 'IOWA' in pg.inner_text('#feat').upper();pg.screenshot(path=out/'cfp-game.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/cfp.html**');pg.wait_for_selector('.g.foc');assert spot()=='0-3',spot()
    pg.keyboard.press('Escape');pg.wait_for_url('**tournaments=1');pg.keyboard.press('Escape');pg.wait_for_url('**/start.html');pg.wait_for_timeout(200);assert 'Tournaments' in pg.inner_text('.t.foc')
    pg.context.close()
    # upcoming game: preview, next game with the arrow, back to the same box
    pg=page(now26);pg.goto((A/'cfp.html').as_uri()+'?year=2026');pg.wait_for_selector('.g.foc');pg.keyboard.press('Enter');pg.wait_for_url('**/preview.html**');pg.wait_for_selector('.odds');pg.wait_for_timeout(300)
    pg.screenshot(path=out/'preview.png');o=pg.evaluate(OF);assert not o,o
    pg.add_style_tag(content=PCF);pg.wait_for_timeout(200);o=pg.evaluate(OF);assert not o,('pc font',o);pg.screenshot(path=out/'preview-pc.png')
    pg.keyboard.press('ArrowDown');pg.wait_for_selector('.lm');o=pg.evaluate(OF);assert not o,('moves',o)
    for n in range(1,5):
        pg.keyboard.press('ArrowDown');pg.wait_for_selector('.pt');pg.wait_for_timeout(200);o=pg.evaluate(OF.replace("'.p,","'.props,.tabs,.p,"));assert not o,('props',n,o);assert pg.evaluate("document.querySelectorAll('.pt td:first-child').length"),n;pg.screenshot(path=out/f'props{n}.png');print('props page',pg.inner_text('.tabs .on'),'rows',pg.locator('.pt tr').count())
    pg.keyboard.press('ArrowDown');assert pg.inner_text('.tabs .on')=='Touchdowns';pg.keyboard.press('Escape');pg.wait_for_selector('.odds')
    pg.keyboard.press('ArrowRight');pg.wait_for_function("document.querySelector('#bowl')?.src.includes('cotton')");pg.wait_for_timeout(200);pg.screenshot(path=out/'preview-thin.png')
    pg.keyboard.press('Escape');pg.wait_for_url('**/cfp.html**');pg.wait_for_selector('.g.foc');assert spot()=='1-3',spot();pg.context.close()
    # a preview left open flips to the live tracker at kickoff
    pg=page(live);pg.goto((A/'preview.html').as_uri()+'?cfp=2026&event=401874299');pg.wait_for_url('**/cfb.html**');pg.context.close()
    pg=page(now26);pg.goto((A/'cfp.html').as_uri()+'?year=2026');pg.wait_for_selector('.g');pg.add_style_tag(content='body{font-family:"Liberation Sans",Arial!important}');pg.wait_for_timeout(300)   # PC fonts run wider than the TV's
    bad=pg.evaluate("[...document.querySelectorAll('.r b,.up span,.n')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)");assert not bad,bad;pg.context.close();b.close()
print('page errors:',errs or 'none');assert not errs;print('ok')
