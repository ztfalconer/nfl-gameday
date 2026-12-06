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
    return {'id':eid,'date':date,'status':{'type':{'state':st,'shortDetail':detail}},'competitions':[c]}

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
    return {'name':name,'labels':labels,'totals':totals,'athletes':[{'athlete':{'shortName':n,'jersey':j},'stats':st} for n,j,st in rows]}
det_players={'team':{'id':'8'},'statistics':[
 cat('passing',["C/ATT","YDS","AVG","TD","INT","SACKS","QBR","RTG"],[('J. Goff','16',["19/26","241","9.3","2","0","1-6","78.4","128.7"])],["19/26","241","9.3","2","0","1-6","",""]),
 cat('rushing',["CAR","YDS","AVG","TD","LONG"],[('J. Gibbs','26',["15","77","5.1","1","22"]),('D. Montgomery','5',["9","31","3.4","0","8"]),('J. Goff','16',["2","3","1.5","0","3"])],["26","111","4.3","1","22"]),
 cat('receiving',["REC","YDS","AVG","TD","LONG","TGTS"],[('A. St. Brown','14',["8","104","13.0","1","31","10"]),('S. LaPorta','87',["4","58","14.5","1","24","5"]),('J. Williams','9',["3","44","14.7","0","27","5"]),('J. Gibbs','26',["3","21","7.0","0","11","3"]),('K. Raymond','4',["1","14","14.0","0","14","2"])],["19","241","12.7","2","31","26"]),
 cat('defensive',["TOT","SOLO","SACKS","TFL","PD","QB HTS","TD"],[('J. Campbell','46',["7","5","0","1","1","0","0"]),('A. Hutchinson','97',["5","4","2","2","0","4","0"]),('B. Branch','32',["5","3","0","0","2","0","0"]),('K. Joseph','29',["4","4","0","0","1","0","0"]),('A. Anzalone','34',["4","2","0.5","1","0","1","0"])]),
 cat('interceptions',["INT","YDS","TD"],[('B. Branch','32',["1","18","0"]),('K. Joseph','29',["1","0","0"])]),
 cat('kicking',["FG","PCT","LONG","XP","PTS"],[('J. Bates','39',["1/1","100.0","44","3/3","6"])]),
]}
summary['boxscore']['players']=[det_players]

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
        if 'summary' in u: return r.fulfill(json=summary)
        m = re.search(r'/nfl/500/(\w+)\.png', u)
        if m: return r.fulfill(body=logo_svg(m.group(1)), content_type='image/svg+xml')
        if u.startswith('file:'): return r.continue_()
        return r.abort()
    pg.route('**/*', route)
    pg.on('console', lambda m: print('console:', m.text) if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: print('pageerror:', e))
    pg.goto(html.as_uri()); pg.wait_for_timeout(1500)
    pg.screenshot(path=out); b.close()
print(out)
