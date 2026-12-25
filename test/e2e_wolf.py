# คนจริง 1 + บอต: หมู่บ้านหมาป่า (รันเซิร์ฟเวอร์ด้วย BOT_MS=250)
import os, sys, random
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:3000')
shots = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
errors, seen = [], set()
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 390, 'height': 740}).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL)
    pg.fill('#name', 'มะลิ'); pg.click('#homeGames .tile:nth-child(4)'); pg.click('#create')
    for n in range(1, 9):
        pg.click('#botPlus'); pg.wait_for_selector(f'#botCount:text("{n}")')
    pg.screenshot(path=f'{shots}/w-lobby.png', full_page=True)
    pg.click('#start'); pg.wait_for_selector('#wGrid'); pg.wait_for_timeout(1700)
    pg.screenshot(path=f'{shots}/w-night.png')
    done = False
    for i in range(1200):
        phase = pg.inner_text('#wPhase')
        if 'ชนะ' in phase: done = True; break
        for key in ('กลางวัน', 'โหวต'):
            if key in phase and key not in seen:
                pg.wait_for_timeout(1200); seen.add(key); pg.screenshot(path=f'{shots}/w-{len(seen)}.png')
        if 'กลางวัน' in phase and pg.locator('#wText').is_enabled() and 'chat' not in seen:
            pg.fill('#wText', 'ใครคือหมาป่า <b>ตอบมา</b>'); pg.click('#wSend'); pg.wait_for_timeout(300)
            assert '<b>ตอบมา</b>' in pg.inner_text('#wChat'); seen.add('chat')
        try:
            ready = pg.locator('#wActions button', has_text='พร้อมโหวต')
            ok = pg.locator('#wActions button', has_text='ยืนยัน')
            targets = pg.locator('.wolf .who.can:not(.sel)')
            if ready.count(): ready.click(timeout=500)
            elif ok.count(): ok.click(timeout=500)
            elif targets.count() and not pg.locator('.wolf .who.sel').count():
                targets.nth(random.randrange(targets.count())).click(timeout=500)
        except Exception as e:
            if 'Timeout' not in str(e): raise
        pg.wait_for_timeout(200)
    pg.wait_for_timeout(1700); pg.screenshot(path=f'{shots}/w-end.png')
    print('หมาป่า จบเกม:', done, sorted(seen), 'errors', errors)
    b.close()
sys.exit(0 if done and not errors else 1)
