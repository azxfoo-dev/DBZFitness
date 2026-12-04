import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
base = 'http://localhost:8765/index.html'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_TUNNEL' not in m.text else None)

    # 1. first run setup -> real localStorage
    pg.goto(base); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{out}/f1-setup.png')
    pg.fill('#su-name', 'Alex')
    for ex, v in [('bench','40'),('chest_fly','40'),('lateral_raise','6'),('hammer_curl','8'),('tricep_pushdown','15'),('shoulder_press','12'),('chest_row','10'),('leg_ext','30'),('lat_pulldown', '30'), ('ham_curl', '20'), ('cable_crunch', '20')]:
        pg.fill(f'[data-setup="{ex}"]', v)
    pg.click('[data-act="setup-go"]'); pg.wait_for_timeout(300)
    print('after setup tab nav present:', pg.locator('.nav').count(), '| power text:', pg.locator('.power-num').inner_text())

    # 2. log a session with a PR
    pg.click('[data-tab="log"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="toggle"][data-ex="bench"]')
    pg.click('[data-act="wplus"][data-ex="bench"]')       # 40 -> 42.5 (>= 2.5% jump => PR)
    pg.click('[data-act="toggle"][data-ex="hammer_curl"]')
    pg.click('[data-act="toggle"][data-ex="lat_pulldown"]')
    pg.click('[data-act="sets"][data-ex="lat_pulldown"]')
    pg.wait_for_timeout(200)
    pg.screenshot(path=f'{out}/f2-log.png')
    print('finish label:', pg.locator('[data-act="finish"]').inner_text().replace('\n', ' '))
    pg.click('[data-act="finish"]'); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{out}/f3-result.png')
    print('modal:', pg.locator('.sheet').inner_text().replace('\n', ' | '))
    pg.click('.sheet [data-act="close-modal"]'); pg.wait_for_timeout(200)

    # 3. body: glow right after logging, then heat
    pg.click('[data-tab="body"]'); pg.wait_for_timeout(300)
    print('lit muscles right after session:', pg.locator('.mus.lit').count())
    pg.click('[data-act="bmode"][data-mode="heat"]'); pg.wait_for_timeout(200)
    pg.locator('.body-svg [data-m="lats"] path').first.click(); pg.wait_for_timeout(200)
    pg.screenshot(path=f'{out}/f4-heat.png')
    print('readout:', pg.locator('.readout').inner_text())

    # 4. status modes
    pg.click('[data-tab="profile"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="mode"][data-mode="hold"]'); pg.wait_for_timeout(200)
    print('hold chip:', pg.locator('.chip.bad').first.inner_text())
    pg.click('[data-act="mode"][data-mode="travel"]'); pg.wait_for_timeout(200)
    print('travel chip:', pg.locator('.chip.warn').first.inner_text())
    pg.click('[data-act="mode"][data-mode="training"]'); pg.wait_for_timeout(200)

    # 5. persistence across reload
    before = pg.locator('.power-num').inner_text()
    pg.reload(); pg.wait_for_timeout(500)
    print('power before/after reload:', before, pg.locator('.power-num').inner_text())
    print('errors:', errs or 'none')
    b.close()
