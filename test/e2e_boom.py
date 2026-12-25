import os, random, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors = []

def modal_choice(pg):
    btns = pg.locator('#modalBody button:not(.link)')
    if btns.count():
        btns.nth(random.randrange(btns.count())).click(timeout=1000)

with sync_playwright() as p:
    b = p.chromium.launch()
    pages = []
    for i in range(3):
        vp = {'width': 1100, 'height': 760} if i == 1 else {'width': 390, 'height': 780}
        pg = b.new_context(viewport=vp).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL)
        pages.append(pg)
    pages[0].click('#homeGames .tile:nth-child(2)')
    pages[0].screenshot(path=f'{shots}/home.png')
    pages[0].fill('#name', 'มะลิ'); pages[0].click('#create')
    pages[0].wait_for_selector('#lobby:not([hidden])')
    code = pages[0].inner_text('#roomCode')
    for i, n in enumerate(['ต้น', 'ฝน'], 1):
        pages[i].fill('#name', n); pages[i].fill('#code', code); pages[i].click('#join')
        pages[i].wait_for_selector('#lobby:not([hidden])')
    pages[0].screenshot(path=f'{shots}/lobby.png')
    pages[0].click('#start')
    pages[2].wait_for_selector('#table:not([hidden])')
    pages[0].wait_for_timeout(500)
    pages[0].screenshot(path=f'{shots}/boom-mobile.png')
    pages[1].screenshot(path=f'{shots}/boom-desktop.png')

    done, plays, reloaded = False, 0, False
    for step in range(600):
        if pages[0].locator('#modalBody h2').count():
            done = True
            break
        for pg in pages:
            try:
                if pg.locator('#modal').is_visible():
                    modal_choice(pg); continue
                if pg.locator('#passBtn').is_visible():
                    pg.click('#nopeBtn' if pg.locator('#nopeBtn').is_visible() and random.random() < .2 else '#passBtn', timeout=1000)
                    continue
                if pg.locator('#deck').is_enabled():
                    cards = pg.locator('#hand .card.can')
                    if random.random() < .5 and cards.count():
                        cards.nth(random.randrange(cards.count())).click(position={'x': 12, 'y': 30}, timeout=1000)
                        if pg.locator('#playBtn').is_visible() and pg.locator('#playBtn').is_enabled():
                            pg.click('#playBtn', timeout=1000); plays += 1; continue
                    pg.click('#deck', force=True, timeout=1000)
            except Exception as e:
                if 'Timeout' not in str(e): raise
            pg.wait_for_timeout(30)
        if step == 4 and not reloaded:
            pages[2].reload(); pages[2].wait_for_selector('#table:not([hidden])'); reloaded = True
    pages[0].wait_for_timeout(400)
    pages[0].screenshot(path=f'{shots}/boom-result.png')
    # หัวห้องเปลี่ยนกลับไปเกม UNO ในห้องเดิมได้
    pages[0].click('#modalBody button:has-text("เปลี่ยนเกม")')
    pages[1].wait_for_selector('#lobby:not([hidden])')
    pages[0].click('#lobbyGames .tile:nth-child(1)')
    pages[1].wait_for_selector('#lobbyGame:has-text("ตัดแปะ")')
    pages[0].click('#start')
    pages[1].wait_for_selector('#discard .card')
    print('จบเกม:', done, '| ลงไพ่', plays, '| reload:', reloaded, '| สลับเกมในห้องเดิม: ok | errors', errors)
    b.close()
    sys.exit(0 if done and not errors else 1)
