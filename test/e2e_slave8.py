# คนจริง 1 + บอต 7 สุ่มระดับ (รันเซิร์ฟเวอร์ด้วย BOT_MS=80)
import os, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 390, 'height': 740}).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL)
    pg.fill('#name', 'มะลิ'); pg.click('#homeGames .tile:nth-child(3)'); pg.click('#create')
    pg.click('#botMax'); pg.wait_for_selector('#botCount:text("7")')
    assert pg.locator('#botMax').is_disabled()
    pg.select_option('#botLevel', 'random'); pg.wait_for_timeout(300); assert pg.input_value('#botLevel') == 'random'
    # สลับไปเกม 4 ที่นั่ง บอตส่วนเกินถูกตัด
    pg.click('#lobbyGames .tile:nth-child(1)'); pg.wait_for_selector('#botCount:text("3")')
    pg.click('#lobbyGames .tile:nth-child(3)'); pg.wait_for_selector('#lobbyGame:text("สลาฟ")'); pg.click('#botMax'); pg.wait_for_selector('#botCount:text("7")')
    pg.screenshot(path=f'{shots}/e-lobby.png', full_page=True)
    pg.click('#start'); pg.wait_for_selector('#table:not([hidden])'); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{shots}/e-table.png')
    done = False
    for i in range(1500):
        if pg.locator('#modal').is_visible():
            if 'ชนะเกม' in pg.inner_text('#modalBody'): done = True; break
            pg.click('#modalBody button.btn', timeout=1000)
        elif pg.locator('#playBtn').is_visible():
            label = pg.inner_text('#playBtn')
            if label.startswith('คืนไพ่'):
                n = int(label.split('/')[1].rstrip(')'))
                for k in range(n): pg.locator('#hand .card').nth(k).dispatch_event('click')
                pg.click('#playBtn', timeout=1000)
            else:
                if pg.locator('#playBtn').is_disabled():
                    c = pg.locator('#hand .card.can')
                    if c.count(): c.first.dispatch_event('click')
                if not pg.locator('#playBtn').is_disabled(): pg.click('#playBtn', timeout=1000)
                elif pg.locator('#passBtn').is_visible(): pg.click('#passBtn', timeout=1000)
        pg.wait_for_timeout(120)
    pg.screenshot(path=f'{shots}/e-end.png')
    print('สลาฟ 8 ที่นั่ง จบเกม:', done, 'errors', errors)
    b.close()
sys.exit(0 if done and not errors else 1)
