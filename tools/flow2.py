import sys, json
from playwright.sync_api import sync_playwright
SP='/tmp/claude-0/-home-claude/bb14f431-8907-53d9-8ac5-63380596d764/scratchpad'
B='http://localhost:8765/'
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(B+'?demo=1&tab=lifts'); pg.wait_for_selector('.chart')
    pg.screenshot(path=SP+'/progress.png',full_page=True)
    pg.click('.mk >> nth=0'); pg.wait_for_timeout(100); print('milestone readout:',pg.inner_text('.readout >> nth=0'))
    pg.click('.hit >> nth=0',position={'x':100,'y':50}); print('day readout:',pg.inner_text('.readout >> nth=0'))
    pg.select_option('[data-lift]','bench'); pg.screenshot(path=SP+'/lift.png',full_page=True)
    pg.goto(B+'?demo=1&tab=log'); pg.wait_for_selector('.ex')
    pg.click('[data-act=toggle][data-ex=bench]')
    pg.click('[data-act=gadd][data-ex=bench]'); pg.click('[data-act="gs-"][data-ex=bench][data-g="0"]')
    print('summary:',pg.inner_text('.ex.on .ex-sub'))
    pg.screenshot(path=SP+'/log.png',full_page=True)
    pg.click('[data-act=ex-new]')
    pg.fill('#xf-name','Incline press'); pg.fill('#xf-start','20')
    for m,n in (('pec_major',1),('delt_front',2),('triceps',3)):
        for _ in range(n): pg.click(f'[data-mc={m}]')
    pg.screenshot(path=SP+'/sheet.png')
    pg.click('[data-act=xf-save]'); pg.wait_for_selector('text=Incline press')
    pg.click('[data-act=finish]'); pg.wait_for_selector('.sheet'); print('result:',pg.inner_text('.sheet .big'))
    print('errors:',errs)
    # paths: seeded strong lifter
    pg2=ctx.new_page(); pg2.goto(B+'?demo=1&tab=profile'); pg2.wait_for_selector('.stage')
    pg2.screenshot(path=SP+'/profile.png',full_page=True)
    br.close()
