"""Every game-page box must show all of its rows, with and without weather. python3 mock/shot_preview.py OUTDIR DIR (DIR: cfb-data nfl.json + data.json)"""
import sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);D=Path(sys.argv[2])
F=json.loads((D/'nfl.json').read_text());bad=0
OPEN={'CHI':('Soldier Field','Chicago','IL')}
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5b7fd0"/></svg>'
def ev(i,e,outdoor):
    t=lambda x,h:{'homeAway':h,'id':x[0],'score':'0','team':{'id':x[0],'abbreviation':x[1],'displayName':x[2],'shortDisplayName':x[2],'name':x[2],'color':x[3],'alternateColor':x[4]},'records':[{'type':'total','name':'overall','summary':'12-3'}]}
    return {'id':i,'date':e['d'],'name':'x','season':{'year':2026,'type':2},'status':{'type':{'state':'pre','shortDetail':''}},'competitions':[{'competitors':[t(e['h'],'home'),t(e['a'],'away')],'broadcasts':[{'names':['FOX']}],'venue':{'fullName':'Soldier Field','indoor':not outdoor,'address':{'city':'Chicago','state':'IL'}},'notes':[]}]}
def summ(e):
    L=lambda k,n,v:{'name':k,'leaders':[{'displayValue':v,'athlete':{'displayName':n,'shortName':n[0]+'. '+n.split(' ',1)[1],'position':{'abbreviation':'QB'}}}]}
    P=[L('passingYards','Michael Penix Jr.','300-450, 4,015 YDS, 25 TD, 10 INT'),L('rushingYards','Jacory Croskey-Merritt','250 CAR, 1,564 YDS, 20 TD'),L('receivingYards','Amon-Ra St. Brown','100 REC, 1,229 YDS, 9 TD')]
    return {'predictor':{'homeTeam':{'gameProjection':'57'}},'leaders':[{'team':{'id':x[0]},'leaders':P} for x in (e['a'],e['h'])]}
OF="""()=>[...document.querySelectorAll('.cols .p')].map(p=>{const b=p.getBoundingClientRect(),c=parseFloat(getComputedStyle(p).paddingBottom),last=Math.max(...[...p.querySelectorAll('*')].map(e=>e.getBoundingClientRect().bottom));return [p.querySelector('h2')?.innerText||'leaders',Math.round(b.bottom-last),p.scrollHeight-p.clientHeight]})"""
with sync_playwright() as p:
    try:b=p.chromium.launch()
    except Exception:b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for name,outdoor in (('weather',True),('dome',False)):
        pg=b.new_context(viewport={'width':1920,'height':1080}).new_page();pg.clock.set_fixed_time('2026-12-30T19:00:00Z');errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        E=[ev(i,e,outdoor) for i,e in F['ev'].items()]
        def route(r):
            u=r.request.url
            if u.startswith('file:'):return r.continue_()
            if 'scoreboard' in u:return r.fulfill(json={'season':{'year':2026,'type':2},'week':{'number':17},'events':E})
            if '/summary' in u:return r.fulfill(json=summ(F['ev'][u.split('event=')[1].split('&')[0]]))
            if 'data/data.json' in u:return r.fulfill(path=str(D/'data.json'),content_type='application/json')
            if 'cfb-data/nfl' in u:return r.fulfill(json=F)
            if 'geocoding' in u:return r.fulfill(json={'results':[{'admin1':'Illinois','latitude':41.8,'longitude':-87.6}]})
            if 'open-meteo' in u:
                t0=1798416000;n=400;return r.fulfill(json={'hourly':{'time':[t0+3600*k for k in range(n)],'temperature_2m':[-12]*n,'precipitation_probability':[10]*n,'precipitation':[0]*n,'snowfall':[0]*n,'weather_code':[3]*n,'wind_speed_10m':[24]*n,'wind_gusts_10m':[20]*n}})
            if '.png' in u:return r.fulfill(body=svg,content_type='image/svg+xml')
            return r.abort()
        pg.route('**/*',route)
        for i in F['ev']:
            if F['ev'][i]['h'][1] not in ('CHI','GB','JAX'):continue
            pg.goto((A/'preview.html').as_uri()+'?sport=nfl&event='+i);pg.wait_for_selector('.cols');pg.wait_for_timeout(1200)
            m=pg.evaluate(OF);ok=all(x[2]<=0 and x[1]>=6 for x in m) and (pg.locator('.wt').count()==(1 if outdoor else 0)) and pg.locator('.bar').count()==3;bad+=not ok
            print('ok ' if ok else 'CUT',name,F['ev'][i]['a'][1],'at',F['ev'][i]['h'][1],'bars',pg.locator('.bar').count(),m,errs or '');pg.screenshot(path=out/f"{name}-{F['ev'][i]['h'][1]}.png")
    b.close()
sys.exit(bool(bad))
