"""Screenshot helper: python3 tools/shot.py <url-or-file> <out.png> [width] [height] [scale]"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 900
h = int(sys.argv[4]) if len(sys.argv) > 4 else 900
sc = float(sys.argv[5]) if len(sys.argv) > 5 else 1
if '://' not in url:
    url = 'file://' + url
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=sc)
    msgs = []
    pg.on('console', lambda m: msgs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: msgs.append(f'pageerror: {e}'))
    pg.goto(url)
    pg.wait_for_timeout(600)
    pg.screenshot(path=out)
    b.close()
    print('\n'.join(msgs) or 'no console errors')
