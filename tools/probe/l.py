import json,io,urllib.request as U,concurrent.futures as C,colorsys
from PIL import Image
g=lambda u:U.urlopen(U.Request(u,headers={'user-agent':'nfl-gameday'}),timeout=20).read()
def stats(b):
    a=Image.open(io.BytesIO(b)).convert('RGBA').resize((80,80));px=[p for p in a.getdata() if p[3]>128]
    if not px:return None
    lin=lambda v:(v/255/12.92 if v/255<=.03928 else ((v/255+.055)/1.055)**2.4)
    L=[.2126*lin(r)+.7152*lin(gg)+.0722*lin(b) for r,gg,b,_ in px];S=[colorsys.rgb_to_hsv(r/255,gg/255,b/255) for r,gg,b,_ in px]
    n=len(px);col=[s for s in S if s[1]>.35 and s[2]>.25]
    return dict(color=round(len(col)/n,3),vis=round(sum((l+.05)/.053>=2.1 for l in L)/n,3),white=round(sum(s[1]<.15 and s[2]>.8 for s in S)/n,3))
out={}
def one(lg,key,name):
    r={}
    for v in('500','500-dark'):
        try:r[v]=stats(g(f'https://a.espncdn.com/i/teamlogos/{lg}/{v}/{key}.png'))
        except Exception as e:r[v]=None
    return lg,key,name,r
jobs=[]
for lg,u in (('ncaa','football/college-football/teams?limit=1000'),('ncaa','basketball/mens-college-basketball/teams?limit=1000'),('nfl','football/nfl/teams?limit=40'),('nba','basketball/nba/teams?limit=40'),('nhl','hockey/nhl/teams?limit=40')):
    for t in json.loads(g('https://site.api.espn.com/apis/site/v2/sports/'+u))['sports'][0]['leagues'][0]['teams']:
        t=t['team'];jobs.append((lg,t['id'] if lg=='ncaa' else t['abbreviation'].lower(),t.get('displayName')))
jobs=list(dict.fromkeys(jobs));print('teams',len(jobs))
with C.ThreadPoolExecutor(8) as ex:R=list(ex.map(lambda j:one(*j),jobs))
pick=[]
for lg,k,n,r in R:
    a,d=r['500'],r['500-dark']
    if not a or not d:continue
    # the dark set drained the color, and the normal logo is mostly visible on black
    if a['color']>=.35 and d['color']<a['color']*.5 and a['vis']>=.72:pick.append((lg,k,n,a,d))
import os;os.makedirs('out',exist_ok=True)
W=10;im=Image.new('RGB',(W*150,((len(pick)+W-1)//W)*160),(7,7,10))
from PIL import ImageDraw;d=ImageDraw.Draw(im)
for i,p in enumerate(pick):
    a=Image.open(io.BytesIO(g(f'https://a.espncdn.com/i/teamlogos/{p[0]}/500/{p[1]}.png'))).convert('RGBA');a.thumbnail((125,125));x,y=i%W*150+12,i//W*160+5;im.paste(a,(x,y),a);d.text((x,y+130),p[2][:22],fill='white')
im.save('out/sheet.png')
for p in pick:print('PICK',p[0],p[1],p[2],p[3],p[4])
for lg,k,n,r in R:
    if k in('254','2390','333','87','213','252') and lg=='ncaa':print('SEE',n,r)
print('IDS',json.dumps({l:[p[1] for p in pick if p[0]==l] for l in('ncaa','nfl','nba','nhl')},separators=(',',':')))
