"""Suggested bets, parlays, line moves, weather, Live Bets and the bet-slip codes, from saved price files. python3 mock/shot_picks.py OUTDIR DIR [phone]
DIR holds the cfb-data files plus data.json, moves/joint/links/parlog.json. Checks that nothing overflows and that each code opens the right link."""
import sys,json,re,datetime
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent.parent;A=R/'app/src/main/assets';out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True);D=Path(sys.argv[2]);PH=len(sys.argv)>3
rd=lambda n:json.loads((D/f'{n}.json').read_text());F=rd('nfl');now=sys.argv[4] if len(sys.argv)>4 else '2026-12-30T15:50:00Z'
VEN={'TB':('Raymond James Stadium','Tampa','FL',False),'CIN':('Paycor Stadium','Cincinnati','OH',False),'NO':('Caesars Superdome','New Orleans','LA',True)}
def comp(s,h):return {'homeAway':h,'id':s[0],'score':'0','team':{'id':s[0],'abbreviation':s[1],'displayName':s[2],'shortDisplayName':s[2],'location':s[2],'color':{'27':'d50a0a','14':'003594','4':'fb4f14','33':'241773'}.get(s[0],'1d428a'),'alternateColor':'ffffff'},'records':[{'type':'total','name':'overall','summary':'8-7'}]}
def ven(a):n,c,s,i=VEN.get(a,('Stadium','Kansas City','MO',False));return {'fullName':n,'address':{'city':c,'state':s},'indoor':i}
B={'season':{'year':2026,'type':2},'week':{'number':17},'events':[{'id':i,'date':e['d'],'season':{'year':2026,'type':2},'status':{'type':{'state':'pre','shortDetail':''}},'competitions':[{'competitors':[comp(e['h'],'home'),comp(e['a'],'away')],'broadcasts':[{'names':['FOX']}],'venue':ven(e['h'][1])}]} for i,e in F['ev'].items()]}
def geo(u):
    n=re.search('name=([^&]+)',u).group(1).replace('%20',' ');s={'Tampa':'Florida','Cincinnati':'Ohio'}.get(n,'Missouri');return {'results':[{'name':n,'admin1':'Elsewhere','latitude':1,'longitude':1},{'name':n,'admin1':s,'latitude':27.9,'longitude':-82.5}]}
def wx():
    t0=int(datetime.datetime.fromisoformat(now.replace('Z','+00:00')).timestamp())//3600*3600;n=16*24;T=[t0+3600*i for i in range(n)]
    return {'hourly':{'time':T,'temperature_2m':[58-(i%4) for i in range(n)],'precipitation_probability':[60]*n,'weather_code':[3 if i%5==0 else 61 if i%5==1 else 63 for i in range(n)],'wind_speed_10m':[12+(i%4)*2.4 for i in range(n)],'wind_gusts_10m':[22]*n}}
def disc(a):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#1d428a" stroke="#fff" stroke-width="4"/><text x="50" y="61" font-family="Arial" font-weight="bold" font-size="30" fill="#fff" text-anchor="middle">{a}</text></svg>'
g=lambda i,a,b,s,x,y,ck,lg='nfl':dict(league=lg,eventId=i,start='2027-01-03T21:05Z',state=s,clock=ck,away=dict(abbr=a[0],name=a[1],score=x,id=a[2]),home=dict(abbr=b[0],name=b[1],score=y,id=b[2]))
CH,DE,PHI,DAL,SF,SE=('CHI','Bears','3'),('DET','Lions','8'),('PHI','Eagles','21'),('DAL','Cowboys','6'),('SF','49ers','25'),('SEA','Seahawks','26')
P=lambda G,p,st,sn,l,v,o=None,tone='close':dict(**G,type='prop',player=p,stat=st,statName=sn,side='over',line=l,value=v,outcome=o,tone=tone,headline='',bar={})
M=lambda G,ty,t,l,m,tone='good':dict(**G,type=ty,team=t,line=l,value=None,outcome=None,tone=tone,headline='',bar=dict(margin=m,scale=13))
g1=g('1',CH,DE,'in',17,24,'6:42 - 3rd');g2=g('2',PHI,DAL,'in',27,20,'11:15 - 4th');g3=g('3',SF,SE,'pre',None,None,'')
BETS=dict(at=0,bets=[dict(id='a',odds=712,stake=25,book='fd',phase='live',settled=None,legs=[P(g1,'Amon-Ra St. Brown','recYds','Receiving Yards',79.5,104,'won'),P(g1,'Jahmyr Gibbs','rushYds','Rushing Yards',79.5,77),P(g1,'Sam LaPorta','rec','Receptions',4.5,4),P(g1,'Jared Goff','passYds','Passing Yards',274.5,181)]),
 dict(id='b',odds=-110,stake=50,book='dk',phase='live',settled=None,legs=[M(g1,'spread','home',-6.5,.5)]),dict(id='c',odds=575,stake=20,book='fd',phase='live',settled=None,legs=[M(g2,'ml','away',0,7),P(g2,'Saquon Barkley','anyTD','Anytime TD (rush/rec)',.5,1,'won')]),
 dict(id='d',odds=-110,stake=30,book=None,phase='pre',settled=None,legs=[M(g3,'spread','away',3.5,0)])])
LIVE=[];AT=now;errs=[];OF="()=>[...document.querySelectorAll('.pn,.cd,.lgs,.props,.p,.tabs,#stage,.bk,.stack')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2).map(e=>[e.className||e.id,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])"
with sync_playwright() as p:
    b=p.chromium.launch();cx=b.new_context(viewport={'width':402,'height':874},screen={'width':402,'height':874},device_scale_factor=2,is_mobile=True,has_touch=True) if PH else b.new_context(viewport={'width':1920,'height':1080})
    pg=cx.new_page();pg.clock.set_fixed_time(now);state={'linked':False,'asks':[]}
    root='https://site.test/app/' if PH else A.as_uri()+'/'
    def route(r):
        u=r.request.url;n=u.split('?')[0].split('/')[-1]
        if u.startswith('https://site.test/app/'):
            f=A/u.split('?')[0].replace('https://site.test/app/','');
            if n=='web.js':return r.fulfill(body=f.read_text()+(R/'web/phone.js').read_text(),content_type='text/javascript')
            if n=='phone.css':f=R/'web/phone.css'
            return r.fulfill(path=f) if f.exists() else r.fulfill(status=404)
        if u.startswith('file:'):return r.continue_()
        if 'bet-tracker' in u:
            state['asks'].append(r.request.headers.get('authorization'))
            if r.request.method=='OPTIONS':return r.fulfill(status=200,headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization'})
            return r.fulfill(json=BETS,headers={'access-control-allow-origin':'*'}) if state['linked'] else r.fulfill(status=401,json={},headers={'access-control-allow-origin':'*'})
        if 'falcons-nest-live' in u:
            q=dict(x.split('=') for x in u.split('?')[1].split('&'));f=json.loads((D/(q['sport']+'.json')).read_text());g=(f.get('games') or {}).get(q['event']);LIVE.append(q)
            return r.fulfill(json={'at':AT,'lines':g,'props':(f.get('props',{}).get(q['event']) or {}).get('list',[])} if g else {'none':'x'},headers={'access-control-allow-origin':'*'})
        if 'raw.githubusercontent' in u and (D/n).exists():return r.fulfill(path=D/n,content_type='application/json',headers={'access-control-allow-origin':'*'})
        if 'geocoding' in u:return r.fulfill(json=geo(u),headers={'access-control-allow-origin':'*'})
        if 'open-meteo' in u:return r.fulfill(json=wx(),headers={'access-control-allow-origin':'*'})
        if 'nfl/scoreboard' in u:return r.fulfill(json=B,headers={'access-control-allow-origin':'*'})
        if '/summary' in u or 'scoreboard' in u:return r.fulfill(json={'events':[]},headers={'access-control-allow-origin':'*'})
        m=re.search(r'teamlogos/\w+/500(?:-dark)?/(\w+)\.png',u)
        if m:return r.fulfill(body=disc(m.group(1).upper()),content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',route);pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and '404' not in m.text and '401' not in m.text else None)
    def shot(n):pg.wait_for_timeout(450);print(n,pg.evaluate(OF) if not PH else pg.evaluate("document.documentElement.scrollWidth"));pg.screenshot(path=out/f'{n}.png',full_page=PH)
    pg.goto(root+'start.html');shot('home')
    pg.goto(root+'preview.html?sport=nfl&event=401873159');pg.wait_for_selector('.odds');shot('game')
    if PH:pg.evaluate("document.querySelector('#toprops').click()")
    else:pg.keyboard.press('ArrowDown')
    pg.wait_for_selector('.lm');shot('moves')
    pg.goto(root+'bets.html?event=401873159');pg.wait_for_selector('.match');shot('bets')
    if not PH:
        pg.keyboard.press('Enter');shot('bets-code');print('  code',pg.evaluate("document.getElementById('qr')?.dataset.url||'no card on this page'"));pg.keyboard.press('Escape');print('  closed',pg.locator('#qr').count()==0,pg.url.split('/')[-1])
        pg.keyboard.press('ArrowDown');pg.wait_for_timeout(500);print('  next game',pg.url.split('=')[-1]);shot('bets2')
    else:print('  buttons',pg.evaluate("[...document.querySelectorAll('a.open')].map(a=>a.href)"))
    for i,n in enumerate(['players','teams','same','yards','tds']):
        pg.goto(root+f'parlays.html?tab={i}');pg.wait_for_selector('.pfoot');shot('par-'+n)
        if not PH and pg.locator('.cd[data-i]').count():
            pg.keyboard.press('ArrowRight');pg.keyboard.press('Enter');pg.wait_for_timeout(200);print('  code',(pg.evaluate("document.getElementById('qr')?.dataset.url||'no card on this page'") or 'none')[:200])
            if i==2:shot('par-code')
            pg.keyboard.press('Escape')
    pg.goto(root+'mybets.html');pg.wait_for_selector('.link');shot('live-link');u=pg.evaluate("document.querySelector('.link').dataset.u");k=pg.evaluate("localStorage.getItem('fn-bets')")
    import hashlib;print('  fingerprint matches',u.split('h=')[1]==hashlib.sha256(k.encode()).hexdigest(),'key not in code',k not in u)
    state['linked']=True;pg.reload();pg.wait_for_selector('.bk');shot('live');print('  auth sent',state['asks'][-1]=='Bearer '+k)
    if not PH:
        pg.keyboard.press('ArrowDown');pg.keyboard.press('Enter');pg.wait_for_timeout(500);print('  opens',pg.url.split('/')[-1])
    b.close()
print('errors',errs or 'none')
print('live asks',len(LIVE),LIVE[:2])
