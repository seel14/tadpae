# คนจริง 2 + บอต 2 ทั้งสองเกม (รันเซิร์ฟเวอร์ด้วย BOT_MS=150)
import os, random, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors = []

def step(pg):
    try:
        if pg.locator('#modal').is_visible():
            b = pg.locator('#modalBody button:not(.link)')
            if b.count(): b.nth(random.randrange(min(b.count(), 4))).click(timeout=500)
        elif pg.locator('#passBtn').is_visible():
            pg.click('#passBtn', timeout=500)
        elif pg.locator('#uno').is_visible():
            pg.click('#uno', timeout=500)
        elif pg.locator('#pass').is_visible():
            pg.click('#pass', timeout=500)
        elif pg.locator('#deck').is_enabled():
            c = pg.locator('#hand .card.can')
            if pg.locator('#swatch').count() and c.count():
                c.first.click(position={'x': 12, 'y': 30}, timeout=500)
            else:
                pg.click('#deck', force=True, timeout=500)
    except Exception as e:
        if 'Timeout' not in str(e): raise

with sync_playwright() as p:
    b = p.chromium.launch()
    for idx, game in enumerate(['uno', 'boom']):
        a, c = [b.new_context(viewport={'width': 390, 'height': 780}).new_page() for _ in range(2)]
        for pg in (a, c):
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.goto(URL)
        a.click(f'#homeGames .tile:nth-child({idx + 1})')
        a.fill('#name', 'มะลิ'); a.click('#create'); a.wait_for_selector('#lobby:not([hidden])')
        c.fill('#name', 'ต้น'); c.fill('#code', a.inner_text('#roomCode')); c.click('#join')
        a.wait_for_selector('#memberList li:nth-child(2)')
        a.click('#botPlus'); a.wait_for_selector('#botCount:text("1")')
        a.click('#botPlus'); a.wait_for_selector('#botCount:text("2")')
        assert a.locator('#botPlus').is_disabled()
        assert a.input_value('#botLevel') == ('easy')
        a.select_option('#botLevel', 'hard'); a.wait_for_timeout(200); assert a.input_value('#botLevel') == 'hard'
        a.screenshot(path=f'{shots}/{game}-lobby.png')
        if game == 'uno': a.select_option('#option', '0')
        a.click('#start'); c.wait_for_selector('#table:not([hidden])')
        a.wait_for_timeout(500); a.screenshot(path=f'{shots}/{game}-table.png')
        done = False
        for i in range(1500):
            if a.locator('#modalBody h2').count(): done = True; break
            step(a); step(c); a.wait_for_timeout(100)
        print(game, 'จบเกม:', done, 'errors', errors)
        assert done
    b.close()
sys.exit(1 if errors else 0)
