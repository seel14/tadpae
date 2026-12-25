# คนจริง 1 + บอต 2: สลาฟ 3 รอบ (รันเซิร์ฟเวอร์ด้วย BOT_MS=150)
import os, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors, seen = [], set()

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 390, 'height': 740}).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL)
    pg.fill('#name', 'มะลิ'); pg.click('#homeGames .tile:nth-child(3)'); pg.click('#create')
    pg.click('#botPlus'); pg.wait_for_selector('#botCount:text("1")'); pg.click('#botPlus'); pg.wait_for_selector('#botCount:text("2")')
    pg.screenshot(path=f'{shots}/s-lobby.png', full_page=True)
    pg.click('#start'); pg.wait_for_selector('#table:not([hidden])'); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{shots}/s-table.png')
    done = False
    for i in range(1200):
        if pg.locator('#modal').is_visible():
            if 'ชนะเกม' in pg.inner_text('#modalBody'): done = True; break
            if 'round' not in seen: seen.add('round'); pg.screenshot(path=f'{shots}/s-round.png')
            pg.click('#modalBody button.btn', timeout=1000)
        elif pg.locator('#playBtn').is_visible():
            if pg.inner_text('#playBtn').startswith('คืนไพ่'):
                if 'give' not in seen: seen.add('give'); pg.screenshot(path=f'{shots}/s-give.png')
                n = int(pg.inner_text('#playBtn').split('/')[1].rstrip(')'))
                for k in range(n): pg.locator('#hand .card').nth(k).dispatch_event('click')
                pg.click('#playBtn', timeout=1000)
            else:
                if pg.locator('#playBtn').is_disabled():
                    c = pg.locator('#hand .card.can')
                    if c.count(): c.first.dispatch_event('click')
                if not pg.locator('#playBtn').is_disabled(): pg.click('#playBtn', timeout=1000); seen.add('play')
                elif pg.locator('#passBtn').is_visible(): pg.click('#passBtn', timeout=1000); seen.add('pass')
        pg.wait_for_timeout(120)
    pg.screenshot(path=f'{shots}/s-end.png')
    print('สลาฟ จบเกม:', done, sorted(seen), 'errors', errors)
    b.close()
sys.exit(0 if done and not errors else 1)
