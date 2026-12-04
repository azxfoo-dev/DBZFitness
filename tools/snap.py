"""Phone-size screenshots of the running app: python3 tools/snap.py <outdir> [url-suffix ...]"""
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
shots = [
    ('profile', '?demo=1&tab=profile'),
    ('log', '?demo=1&tab=log'),
    ('body-glow', '?demo=1&tab=body'),
    ('body-heat', '?demo=1&tab=body&mode=heat'),
    ('lifts', '?demo=1&tab=lifts'),
    ('settings', '?demo=1&tab=settings'),
]
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    for name, qs in shots:
        pg = ctx.new_page()
        msgs = []
        pg.on('console', lambda m, msgs=msgs: msgs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e, msgs=msgs: msgs.append(f'pageerror: {e}'))
        pg.goto('http://localhost:8765/index.html' + qs)
        pg.wait_for_timeout(900)
        pg.screenshot(path=f'{out}/{name}.png', full_page=True)
        print(name, '|', '; '.join(msgs) or 'ok')
        pg.close()
    b.close()
