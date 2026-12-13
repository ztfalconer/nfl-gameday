"""Render cbb.html / start.html against real ESPN samples saved by the probe job (in /tmp/probe)."""
import sys, re, json
from pathlib import Path
from playwright.sync_api import sync_playwright
P=Path('/tmp/probe'); A=Path(__file__).resolve().parent.parent/'app/src/main/assets'
page=sys.argv[1]; out=sys.argv[2]; keys=sys.argv[3:]
sb=json.load(open(P/'sb-all.json')); states={e['id']:e['status']['type']['state'] for e in sb['events']}
sums={st:(P/f'sum-{st}.json').read_text() for st in ['pre','in','post'] if (P/f'sum-{st}.json').exists()}
def svg(t): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#345" stroke="#fff" stroke-width="4"/><text x="50" y="60" font-family="Arial" font-size="26" fill="#fff" text-anchor="middle">{t}</text></svg>'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1920,'height':1080})
    def route(r):
        u=r.request.url
        if u.startswith('file:') or u.startswith('http://127.0.0.1'): return r.continue_()
        if 'mens-college-basketball/scoreboard' in u: return r.fulfill(body=(P/'sb-all.json').read_text(),content_type='application/json')
        m=re.search(r'summary\?event=(\d+)',u)
        if m: return r.fulfill(body=sums.get(states.get(m.group(1),'post'),'{}'),content_type='application/json')
        m=re.search(r'/teams/(\d+)/schedule',u)
        if m and (P/f'sched-{m.group(1)}.json').exists(): return r.fulfill(body=(P/f'sched-{m.group(1)}.json').read_text(),content_type='application/json')
        m=re.search(r'/(\d+|\w+)\.png',u)
        if m: return r.fulfill(body=svg(m.group(1)[:4].upper()),content_type='image/svg+xml')
        return r.abort()
    pg.route('**/*',route)
    pg.on('pageerror',lambda e:print('pageerror:',e))
    pg.on('console',lambda m:print('console:',m.text) if m.type=='error' else None)
    pg.goto(('http://127.0.0.1:8765/'+page) if __import__('os').environ.get('WEB') else (A/page).as_uri()); pg.wait_for_timeout(1800)
    for k in keys: pg.keyboard.press(k); pg.wait_for_timeout(500)
    pg.screenshot(path=out); b.close()
print(out)
