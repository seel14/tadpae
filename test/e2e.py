import os, random, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors = []

with sync_playwright() as p:
    b = p.chromium.launch()
    pages = []
    for i in range(4):
        vp = {'width': 1100, 'height': 760} if i == 1 else {'width': 390, 'height': 800}
        pg = b.new_context(viewport=vp).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL)
        pages.append(pg)
    pages[0].screenshot(path=f'{shots}/home.png')
    pages[0].fill('#name', 'มะลิ'); pages[0].click('#create')
    pages[0].wait_for_selector('#lobby:not([hidden])')
    code = pages[0].inner_text('#roomCode')
    for i, n in enumerate(['ต้น', 'ฝน', 'เมฆ'], 1):
        pages[i].fill('#name', n); pages[i].fill('#code', code); pages[i].click('#join')
        pages[i].wait_for_selector('#lobby:not([hidden])')
    pages[0].screenshot(path=f'{shots}/lobby.png')
    pages[0].select_option('#target', '0'); pages[0].click('#start')
    pages[3].wait_for_selector('#table:not([hidden])')
    pages[0].wait_for_timeout(600)

    done, shot, reloaded = False, False, False
    for step in range(900):
        if pages[0].locator('#modalBody h2').count():
            done = True
            break
        for pg in pages:
            if pg.locator('#catch').is_visible() and random.random() < .3:
                pg.click('#catch', timeout=1000)
            if pg.locator('#modal').is_visible():
                btns = pg.locator('#modalBody .colors button, #modalBody .btn')
                if btns.count():
                    btns.nth(random.randrange(min(btns.count(), 4))).click(timeout=1000)
                continue
            if pg.locator('#uno').is_visible():
                pg.click('#uno', timeout=1000)
            cards = pg.locator('#hand .card.can')
            if cards.count():
                cards.first.click(position={'x': 12, 'y': 30}, timeout=2000)
            elif pg.locator('#pass').is_visible():
                pg.click('#pass')
            elif pg.locator('#deck').is_enabled():
                pg.click('#deck', force=True)
            pg.wait_for_timeout(30)
        if step == 4 and not shot:
            pages[0].wait_for_timeout(2500)
            pages[0].screenshot(path=f'{shots}/table-mobile.png')
            pages[1].screenshot(path=f'{shots}/table-desktop.png')
            shot = True
        if step == 6 and not reloaded:
            pages[2].reload(); pages[2].wait_for_selector('#table:not([hidden])'); reloaded = True
    pages[0].wait_for_timeout(500)
    pages[0].screenshot(path=f'{shots}/result.png')
    print('จบเกม:', done, '| reload กลับเข้าที่เดิม:', reloaded, '| steps', step, '| errors', errors)
    b.close()
    sys.exit(0 if done and not errors else 1)
