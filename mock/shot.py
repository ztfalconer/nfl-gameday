"""Render the board with mock ESPN-shaped data (the sandbox can't reach ESPN)."""
import json, sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright

T = {  # abbr: (id, name, color, record)
 'DET':('8','Lions','0076b6','10-2'),'CHI':('3','Bears','0b162a','5-7'),
 'GB':('9','Packers','203731','8-4'),'MIN':('16','Vikings','4f2683','7-5'),
 'KC':('12','Chiefs','e31837','9-3'),'BUF':('2','Bills','00338d','9-3'),
 'PHI':('21','Eagles','004c54','8-4'),'DAL':('6','Cowboys','041e42','6-6'),
 'SF':('25','49ers','aa0000','7-5'),'SEA':('26','Seahawks','002244','8-4'),
 'BAL':('33','Ravens','241773','8-4'),'PIT':('23','Steelers','ffb612','7-5'),
 'MIA':('15','Dolphins','008e97','5-7'),'NYJ':('20','Jets','125740','4-8'),
 'LAR':('14','Rams','003594','8-4'),'ARI':('22','Cardinals','97233f','4-8'),
 'CIN':('4','Bengals','fb4f14','6-6'),'CLE':('5','Browns','311d00','3-9'),
 'DEN':('7','Broncos','fb4f14','9-3'),'LV':('13','Raiders','000000','2-10'),
 'TB':('27','Buccaneers','d50a0a','7-5'),'NO':('18','Saints','d3bc8d','4-8'),
 'HOU':('34','Texans','03202f','7-5'),'IND':('11','Colts','002c5f','7-5'),
 'ATL':('1','Falcons','a71930','5-7'),'CAR':('29','Panthers','0085ca','5-7'),
}
def comp(abbr, ha, score, winner=None):
    i,n,c,r = T[abbr]
    return {'id':i,'homeAway':ha,'score':str(score),'winner':winner,
            'team':{'id':i,'abbreviation':abbr,'shortDisplayName':n,'displayName':n,'name':n,'color':c,
                    'logo':f'https://a.espncdn.com/i/teamlogos/nfl/500/{abbr.lower()}.png'},
            'records':[{'type':'total','summary':r}]}
def ev(eid, away, home, st, detail, a_s=0, h_s=0, sit=None, date='2026-12-06T18:00Z', net='FOX'):
    w = (a_s>h_s) if st=='post' else None
    c = {'competitors':[comp(away,'away',a_s,w if w is None else w), comp(home,'home',h_s,None if w is None else not w)],
         'broadcasts':[{'names':[net]}],'venue':{'fullName':'Ford Field'},'situation':sit or {},
         'odds':[{'details':'DET -6.5','overUnder':47.5}]}
    return {'id':eid,'date':date,'season':{'year':2026,'type':2,'slug':'regular-season'},'status':{'type':{'state':st,'shortDetail':detail}},'competitions':[c]}

events = [
 ev('1','CHI','DET','in','3rd 6:42',17,24,{'possession':'8','possessionText':'CHI 38','downDistanceText':'2nd & 7 at CHI 38','shortDownDistanceText':'2nd & 7','distance':7,'isRedZone':False,'lastPlay':{'text':'J.Goff pass short right to A.St. Brown for 9 yards'}}),
 ev('2','GB','MIN','in','2nd 2:00',10,13,{'possession':'9','shortDownDistanceText':'3rd & 2','isRedZone':True,'lastPlay':{'text':'J.Jacobs rush up the middle for 4 yards'}}),
 ev('3','PHI','DAL','in','4th 11:15',27,20,{'possession':'6','shortDownDistanceText':'1st & 10','lastPlay':{'text':'Dak Prescott sacked at DAL 30 for -6'}},net='CBS'),
 ev('4','BAL','PIT','in','Half',14,14,{'lastPlay':{'text':'End of 2nd quarter'}},net='CBS'),
 ev('5','MIA','NYJ','post','Final',23,16),
 ev('6','CIN','CLE','post','Final/OT',30,27),
 ev('7','TB','NO','in','3rd 0:48',21,7,{'possession':'27','shortDownDistanceText':'4th & 1','lastPlay':{'text':'B.Mayfield pass deep left to M.Evans for 31 yards'}}),
 ev('8','HOU','IND','in','1st 3:12',3,0,{'possession':'11','shortDownDistanceText':'2nd & 10','lastPlay':{'text':'Field goal is GOOD, 44 yards'}}),
 ev('9','SF','SEA','pre','Sun 4:05 PM',date='2026-12-06T21:05Z',net='FOX'),
 ev('10','LAR','ARI','pre','Sun 4:25 PM',date='2026-12-06T21:25Z',net='CBS'),
 ev('11','DEN','LV','pre','Sun 4:25 PM',date='2026-12-06T21:25Z',net='CBS'),
 ev('12','ATL','CAR','pre','Sun 1:00 PM',date='2026-12-06T18:00Z'),
 ev('13','KC','BUF','pre','Sun 8:20 PM',date='2026-12-07T01:20Z',net='NBC'),
]
events[11]['status']={'type':{'state':'post','shortDetail':'Final'}}
events[0]['status'].update({'period':3,'displayClock':'6:42'})
events[11]['competitions'][0]['competitors'][0].update(score='20',winner=True); events[11]['competitions'][0]['competitors'][1].update(score='17',winner=False)
scoreboard={'season':{'year':2026,'type':2},'week':{'number':14},'events':events}

def st(name,a,h): return name,a,h
rows=[('totalYards','352','298'),('netPassingYards','241','187'),('rushingYards','111','111'),('firstDowns','21','17'),
      ('thirdDownEff','6-10','4-11'),('turnovers','0','2'),('totalPenaltiesYards','4-35','6-55'),('possessionTime','24:51','17:27')]
summary={'boxscore':{'teams':[
  {'team':{'id':'3'},'statistics':[{'name':k,'displayValue':b} for k,a,b in rows]},
  {'team':{'id':'8'},'statistics':[{'name':k,'displayValue':a} for k,a,b in rows]}]},
 'leaders':[
  {'team':{'id':'3'},'leaders':[{'name':'passingYards','leaders':[{'displayValue':'16/27, 187 YDS, 1 TD, 2 INT','athlete':{'shortName':'C. Williams'}}]},
                                {'name':'rushingYards','leaders':[{'displayValue':'14 CAR, 68 YDS','athlete':{'shortName':'D. Swift'}}]},
                                {'name':'receivingYards','leaders':[{'displayValue':'5 REC, 81 YDS, 1 TD','athlete':{'shortName':'R. Odunze'}}]}]},
  {'team':{'id':'8'},'leaders':[{'name':'passingYards','leaders':[{'displayValue':'19/26, 241 YDS, 2 TD','athlete':{'shortName':'J. Goff'}}]},
                                {'name':'rushingYards','leaders':[{'displayValue':'15 CAR, 77 YDS, 1 TD','athlete':{'shortName':'J. Gibbs'}}]},
                                {'name':'receivingYards','leaders':[{'displayValue':'8 REC, 104 YDS, 1 TD','athlete':{'shortName':'A. St. Brown'}}]}]}],
 'winprobability':[{'homeWinPercentage':0.784}],'scoringPlays':[{'text':'J.Gibbs 3 yd run'}]}


def cat(name,labels,rows,totals=None):
    FULL={'A. St. Brown':'Amon-Ra St. Brown','J. Goff':'Jared Goff','J. Gibbs':'Jahmyr Gibbs','D. Montgomery':'David Montgomery','S. LaPorta':'Sam LaPorta','J. Williams':'Jameson Williams','K. Raymond':'Kalif Raymond','J. Campbell':'Jack Campbell','A. Hutchinson':'Aidan Hutchinson','B. Branch':'Brian Branch','K. Joseph':'Kerby Joseph','A. Anzalone':'Alex Anzalone','J. Bates':'Jake Bates'}
    return {'name':name,'labels':labels,'totals':totals,'athletes':[{'athlete':{'shortName':n,'displayName':FULL.get(n,n),'jersey':j},'stats':st} for n,j,st in rows]}
det_players={'team':{'id':'8'},'statistics':[
 cat('passing',["C/ATT","YDS","AVG","TD","INT","SACKS","QBR","RTG"],[('J. Goff','16',["19/26","241","9.3","2","0","1-6","78.4","128.7"])],["19/26","241","9.3","2","0","1-6","",""]),
 cat('rushing',["CAR","YDS","AVG","TD","LONG"],[('J. Gibbs','26',["15","77","5.1","1","22"]),('D. Montgomery','5',["9","31","3.4","0","8"]),('J. Goff','16',["2","3","1.5","0","3"])],["26","111","4.3","1","22"]),
 cat('receiving',["REC","YDS","AVG","TD","LONG","TGTS"],[('A. St. Brown','14',["8","104","13.0","1","31","10"]),('S. LaPorta','87',["4","58","14.5","1","24","5"]),('J. Williams','9',["3","44","14.7","0","27","5"]),('J. Gibbs','26',["3","21","7.0","0","11","3"]),('K. Raymond','4',["1","14","14.0","0","14","2"])],["19","241","12.7","2","31","26"]),
 cat('defensive',["TOT","SOLO","SACKS","TFL","PD","QB HTS","TD"],[('J. Campbell','46',["7","5","0","1","1","0","0"]),('A. Hutchinson','97',["5","4","2","2","0","4","0"]),('B. Branch','32',["5","3","0","0","2","0","0"]),('K. Joseph','29',["4","4","0","0","1","0","0"]),('A. Anzalone','34',["4","2","0.5","1","0","1","0"])]),
 cat('interceptions',["INT","YDS","TD"],[('B. Branch','32',["1","18","0"]),('K. Joseph','29',["1","0","0"])]),
 cat('kicking',["FG","PCT","LONG","XP","PTS"],[('J. Bates','39',["1/1","100.0","44","3/3","6"])]),
]}
summary['boxscore']['players']=[det_players]


import random
random.seed(7)
OPPS=['GB','CHI','MIN','TB','KC','BAL','DAL','SEA','LAR','PHI','NO','HOU','CHI']
sched={'events':[]}; season_sum={}
DET_P=[('J. Goff','16','QB'),('J. Gibbs','26','RB'),('D. Montgomery','5','RB'),('A. St. Brown','14','WR'),('J. Williams','9','WR'),('S. LaPorta','87','TE'),('K. Raymond','4','WR'),('B. Wright','89','TE')]
for i,o in enumerate(OPPS):
    eid=f's{i+1}'; home=i%2==0
    pf=random.choice([17,20,24,27,30,31,34,38,42,13]); pa=random.choice([10,14,17,20,21,24,27,28])
    sched['events'].append({'id':eid,'date':f'2026-09-{7+i:02d}T17:00Z','week':{'number':i+1},'seasonType':{'type':2},
      'competitions':[{'status':{'type':{'completed':True}},'competitors':[{'id':'8','team':{'id':'8'}},{'id':'99','team':{'id':'99'}}]}]})
    def r(a,b): return random.randint(a,b)
    goff=[f"{r(18,28)}/{r(28,38)}",str(r(190,340)),"0",str(r(0,3)),str(r(0,2))]
    rec_rows=[]
    for n,j,_ in DET_P[3:]:
        base={'A. St. Brown':(6,90),'J. Williams':(4,65),'S. LaPorta':(4,50),'K. Raymond':(2,20),'B. Wright':(1,10)}[n]
        if random.random()<.08 and n!='A. St. Brown': continue
        rc=max(0,base[0]+r(-3,3)); y=max(0,base[1]+r(-40,50)); td=1 if random.random()<(.45 if n=='A. St. Brown' else .25) else 0
        rec_rows.append({'athlete':{'id':n,'shortName':n,'jersey':j},'stats':[str(rc),str(y),"",str(td),str(r(8,45)),str(rc+r(0,4))]})
    rush_rows=[]
    for n,j,b in [('J. Gibbs','26',(15,85)),('D. Montgomery','5',(11,48)),('J. Goff','16',(2,4))]:
        c=max(1,b[0]+r(-4,4)); y=max(0,b[1]+r(-35,45)); td=1 if random.random()<(.5 if n=='J. Gibbs' else .35 if n=='D. Montgomery' else .03) else 0
        rush_rows.append({'athlete':{'id':n,'shortName':n,'jersey':j},'stats':[str(c),str(y),"",str(td),str(r(4,40))]})
    dets=[{'athlete':{'id':n,'shortName':n,'jersey':j},'stats':[str(r(2,9)),str(r(1,6)),str(random.choice([0,0,0.5,1,1,2])) ,"0","0","0","0"]} for n,j in [('A. Hutchinson','97'),('J. Campbell','46'),('B. Branch','32'),('A. Anzalone','34'),('D. Reader','98')]]
    tstats=lambda: [{'name':'totalYards','displayValue':str(r(280,460))},{'name':'netPassingYards','displayValue':str(r(180,320))},{'name':'rushingYards','displayValue':str(r(70,170))},{'name':'firstDowns','displayValue':str(r(16,28))},{'name':'thirdDownEff','displayValue':f"{r(3,8)}-{r(10,14)}"},{'name':'turnovers','displayValue':str(r(0,3))},{'name':'sacksYardsLost','displayValue':f"{r(0,4)}-{r(0,25)}"},{'name':'totalPenaltiesYards','displayValue':f"{r(3,9)}-{r(20,80)}"},{'name':'possessionTime','displayValue':f"{r(25,35)}:{r(10,59)}"}]
    line=random.choice([-7.5,-6.5,-3,-2.5,-1,1.5,3])
    season_sum[eid]={'header':{'competitions':[{'competitors':[{'id':'8','homeAway':'home' if home else 'away','score':str(pf),'team':{'abbreviation':'DET'}},{'id':'99','homeAway':'away' if home else 'home','score':str(pa),'team':{'abbreviation':o}}]}]},
      'pickcenter':[{'details':f"DET {line}" if line<0 else f"{o} {-line}",'overUnder':random.choice([44.5,46.5,48.5,50.5,52.5])}],
      'boxscore':{'teams':[{'team':{'id':'8'},'statistics':tstats()},{'team':{'id':'99'},'statistics':tstats()}],
        'players':[{'team':{'id':'8'},'statistics':[
          {'name':'passing','labels':["C/ATT","YDS","AVG","TD","INT","SACKS","QBR","RTG"],'athletes':[{'athlete':{'id':'J. Goff','shortName':'J. Goff','jersey':'16'},'stats':[goff[0],goff[1],"",goff[3],goff[4],"1-6","",""]}]},
          {'name':'rushing','labels':["CAR","YDS","AVG","TD","LONG"],'athletes':rush_rows},
          {'name':'receiving','labels':["REC","YDS","AVG","TD","LONG","TGTS"],'athletes':rec_rows},
          {'name':'defensive','labels':["TOT","SOLO","SACKS","TFL","PD","QB HTS","TD"],'athletes':dets},
          {'name':'interceptions','labels':["INT","YDS","TD"],'athletes':[{'athlete':{'id':'B. Branch','shortName':'B. Branch','jersey':'32'},'stats':["1","12","0"]}] if random.random()<.3 else []},
          {'name':'kicking','labels':["FG","PCT","LONG","XP","PTS"],'athletes':[{'athlete':{'id':'J. Bates','shortName':'J. Bates','jersey':'39'},'stats':[f"{r(1,3)}/3","",str(r(30,55)),"3/3",str(r(6,12))]}]}]}]}}

def logo_svg(abbr):
    c = T.get(abbr.upper(),('','', '444',''))[2]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#{c}" stroke="#fff" stroke-width="4"/><text x="50" y="62" font-family="Arial" font-weight="bold" font-size="30" fill="#fff" text-anchor="middle">{abbr.upper()}</text></svg>'

html = Path(__file__).resolve().parent.parent/'app/src/main/assets/index.html'
out = sys.argv[1] if len(sys.argv)>1 else '/home/claude/board.png'
w,h = (int(x) for x in (sys.argv[2] if len(sys.argv)>2 else '1920x1080').split('x'))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':w,'height':h})
    def route(r):
        u = r.request.url
        if 'scoreboard' in u: return r.fulfill(json=scoreboard)
        if 'raw.githubusercontent.com' in u: return r.fulfill(body=open(__import__('os').environ.get('MOCKDATA',str(Path(__file__).parent/'data.json'))).read(),content_type='application/json')
        if 'api.github.com' in u: return r.fulfill(json={'name':'NFL Gameday (build 8)'})
        if '/teams/8/schedule' in u: return r.fulfill(json=sched)
        m2=re.search(r'summary\?event=(s\d+)',u)
        if m2: return r.fulfill(json=season_sum[m2.group(1)])
        if 'summary' in u: return r.fulfill(json=summary)
        m = re.search(r'/nfl/500/(\w+)\.png', u)
        if m: return r.fulfill(body=logo_svg(m.group(1)), content_type='image/svg+xml')
        if u.startswith('file:') or u.startswith('http://127.0.0.1'): return r.continue_()
        return r.abort()
    pg.route('**/*', route)
    pg.on('console', lambda m: print('console:', m.text) if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: print('pageerror:', e))
    import os
    pg.goto(os.environ['BASEURL'] if os.environ.get('BASEURL') else html.as_uri()); pg.wait_for_timeout(1500)
    mode=sys.argv[3] if len(sys.argv)>3 else ''
    if mode: pg.evaluate('Home.close()')
    if mode=='box': pg.evaluate("view=viewList().findIndex(v=>/^box/.test(v));applyView()"); pg.wait_for_timeout(600); print(pg.evaluate("[viewList(),$('lbc').style.cssText,[...document.querySelectorAll('#feat *')].filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth).map(e=>e.className+':'+e.textContent.slice(0,30))]"))
    if mode=='season': pg.evaluate("Screens.show('team','DET')"); pg.wait_for_timeout(2000)
    elif mode.startswith('team:'): pg.evaluate(f"Screens.show('team','{mode[5:]}')"); pg.wait_for_timeout(2000)
    elif mode=='parlays': pg.evaluate("Screens.show('parlays')"); pg.wait_for_timeout(2000)
    elif mode=='match': pg.evaluate("view=viewList().indexOf('match');applyView()"); pg.wait_for_timeout(2000)
    elif mode=='detail': pg.evaluate("view=viewList().indexOf('match');applyView()"); pg.wait_for_timeout(2000); pg.keyboard.press('Enter'); pg.wait_for_timeout(300); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300)
    elif mode=='detail2': pg.evaluate("view=viewList().indexOf('match');applyView()"); pg.wait_for_timeout(2000); pg.keyboard.press('Enter'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
    elif mode=='detailback': pg.evaluate("view=viewList().indexOf('match');applyView()"); pg.wait_for_timeout(2000); print('pre:', pg.evaluate("[Screens.current()?.kind, focIdx]")); pg.keyboard.press('Enter'); print('sel:', pg.evaluate("[Screens.current()?.kind,Screens.current()?.sel]")); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500); pg.keyboard.press('Escape'); pg.wait_for_timeout(500); print('after back:', pg.evaluate("[Screens.current()?.kind,Screens.current()?.sel,Screens.current()?.fromGame]"))
    elif mode=='live': pg.evaluate("Screens.show('parlays')"); pg.wait_for_timeout(1500); print('dbg:', pg.evaluate("[featId, !!Screens.data()?.pregame, viewList()]")); pg.evaluate("Screens.close();view=viewList().indexOf('live');applyView()"); pg.wait_for_timeout(1500)
    elif mode=='tracker': pg.evaluate("Screens.show('tracker')"); pg.wait_for_timeout(1500)
    elif mode=='daily': pg.evaluate("Screens.show('daily')"); pg.wait_for_timeout(1500)
    elif mode=='home6': pg.evaluate("Screens.show('parlays')"); pg.wait_for_timeout(1500); pg.evaluate("Screens.close();Home.open()"); pg.wait_for_timeout(500); pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)
    elif mode=='homepick': pg.evaluate("Screens.show('parlays')"); pg.wait_for_timeout(1500); pg.evaluate("Screens.close();Home.open()"); pg.wait_for_timeout(500); pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200); print('screen:', pg.evaluate("Screens.current()?.kind"))
    elif mode in('perf','method'): pg.evaluate("Screens.show('parlays')"); pg.wait_for_timeout(1500); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300)
    if mode=='method': pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300)
    if mode=='webtap': pg.evaluate('Home.close()'); pg.mouse.click(120,1035); pg.wait_for_timeout(1500)
    if mode=='webhome': pg.evaluate("Home.open()"); pg.wait_for_timeout(300); pg.mouse.click(700,400); pg.wait_for_timeout(1500)
    if mode=='webleg': pg.evaluate("view=viewList().indexOf('match');applyView()"); pg.wait_for_timeout(1500); pg.mouse.click(1570,330); pg.wait_for_timeout(800)
    pg.screenshot(path=out); b.close()
print(out)
