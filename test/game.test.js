'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Game, buildDeck, COLORS } = require('../games/uno');

const C = (c, v, n = 0) => ({ id: `t${c}${v}${n}`, c, v });
function setup(n, hands, top = C('r', '5', 9)) {
  const g = new Game(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })));
  g.phase = 'play'; g.turn = 0; g.dir = 1; g.discard = [top]; g.color = top.c; g.unoTarget = null;
  hands.forEach((h, i) => { g.players[i].hand = h; });
  return g;
}
const total = (g) => g.deck.length + g.discard.length + g.players.reduce((s, p) => s + p.hand.length, 0);
const filler = () => [C('b', '1'), C('b', '2'), C('b', '3')];

test('สำรับมี 108 ใบ', () => {
  const d = buildDeck();
  assert.equal(d.length, 108);
  assert.equal(d.filter((c) => c.v === '0').length, 4);
  assert.equal(d.filter((c) => c.v === 'wd4').length, 4);
  assert.equal(d.filter((c) => c.c === 'r').length, 25);
});

test('ลงไพ่ผิดสี/ผิดตา ไม่ได้', () => {
  const g = setup(2, [[C('b', '1')], filler()]);
  assert.throws(() => g.play('p0', 'tb10'));
  assert.throws(() => g.draw('p1'));
});

test('ข้าม และ ย้อนทิศ (2 คน = ข้าม)', () => {
  let g = setup(3, [[C('r', 'skip'), ...filler()], filler(), filler()]);
  g.play('p0', 'trskip0'); assert.equal(g.current.id, 'p2');
  g = setup(3, [[C('r', 'rev'), ...filler()], filler(), filler()]);
  g.play('p0', 'trrev0'); assert.equal(g.current.id, 'p2'); assert.equal(g.dir, -1);
  g = setup(2, [[C('r', 'rev'), ...filler()], filler()]);
  g.play('p0', 'trrev0'); assert.equal(g.current.id, 'p0');
});

test('+2 จั่วและเสียตา', () => {
  const g = setup(3, [[C('r', 'd2'), ...filler()], filler(), filler()]);
  g.play('p0', 'trd20');
  assert.equal(g.players[1].hand.length, 5); assert.equal(g.current.id, 'p2');
});

test('+4: ยอมรับ / ท้าสำเร็จ / ท้าพลาด', () => {
  const mk = (extra) => setup(3, [[C('w', 'wd4'), extra, C('b', '7')], filler(), filler()]);
  let g = mk(C('r', '1')); g.play('p0', 'twwd40', 'g'); g.respondDraw4('p1', false);
  assert.equal(g.players[1].hand.length, 7); assert.equal(g.current.id, 'p2');
  g = mk(C('r', '1')); g.play('p0', 'twwd40', 'g'); const rv = g.respondDraw4('p1', true);
  assert.equal(g.players[0].hand.length, 6); assert.equal(g.current.id, 'p1'); assert.equal(rv.to, 'p1');
  g = mk(C('y', '5')); g.play('p0', 'twwd40', 'g'); g.respondDraw4('p1', true); // มีเลขตรงแต่ไม่มีสีตรง = ถูกกติกา
  assert.equal(g.players[1].hand.length, 9); assert.equal(g.current.id, 'p2');
});

test('ลืมประกาศถูกจับ จั่ว 2; ประกาศแล้วจับไม่ได้; คนถัดไปเริ่มตาแล้วจับไม่ได้', () => {
  const mk = () => setup(2, [[C('r', '1'), C('b', '9')], filler()]);
  let g = mk(); g.play('p0', 'tr10'); g.catchUno('p1'); assert.equal(g.players[0].hand.length, 3);
  g = mk(); g.callUno('p0'); g.play('p0', 'tr10'); assert.throws(() => g.catchUno('p1'));
  g = mk(); g.play('p0', 'tr10'); g.callUno('p0'); assert.throws(() => g.catchUno('p1'));
  g = mk(); g.play('p0', 'tr10'); g.draw('p1'); assert.throws(() => g.catchUno('p1'));
});

test('ใบสุดท้ายเป็น +2: คนถัดไปจั่วก่อนนับแต้ม', () => {
  const g = setup(2, [[C('r', 'd2')], [C('b', '3')]]);
  g.play('p0', 'trd20');
  assert.equal(g.phase, 'roundEnd');
  assert.equal(g.result.hands[1].hand.length, 3);
});

test('ใบสุดท้ายเป็น +4: รอตอบรับก่อนจบรอบ', () => {
  const g = setup(2, [[C('w', 'wd4')], [C('b', '3')]]);
  g.play('p0', 'twwd40', 'b'); assert.equal(g.phase, 'challenge');
  g.respondDraw4('p1', false); assert.equal(g.phase, 'roundEnd');
  assert.equal(g.result.hands[1].hand.length, 5);
});

test('view ไม่รั่วไพ่คนอื่น', () => {
  const g = setup(2, [[C('r', '1')], [C('g', '8', 7)]]);
  assert.ok(!JSON.stringify(g.view('p0')).includes('tg87'));
});

test('จำลอง 3,000 เกมพร้อมคนออกกลางคัน: จบได้ ไพ่ครบ 108', () => {
  for (let k = 0; k < 3000; k++) {
    let seed = k + 1;
    const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const n = 2 + (k % 3);
    const g = new Game(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), { target: k % 2 ? 200 : 0, rng });
    let steps = 0;
    while (g.phase !== 'gameEnd') {
      assert.ok(++steps < 20000, 'เกมค้าง seed ' + k);
      if (g.phase === 'roundEnd') { g.startRound(); continue; }
      const id = g.current.id;
      if (g.unoTarget && rng() < 0.3) { g.catchUno(g.players.find((p) => p.id !== g.unoTarget).id); continue; }
      if (rng() < 0.002) { g.removePlayer(g.players[Math.floor(rng() * g.players.length)].id); continue; }
      if (g.phase === 'chooseColor') g.chooseColor(id, COLORS[Math.floor(rng() * 4)]);
      else if (g.phase === 'challenge') g.respondDraw4(id, rng() < 0.5);
      else {
        const ids = g.playableIds(id);
        if (ids.length) {
          if (g.current.hand.length === 2 && rng() < 0.5) g.callUno(id);
          g.play(id, ids[Math.floor(rng() * ids.length)], COLORS[Math.floor(rng() * 4)]);
        } else if (g.phase === 'drawn') g.pass(id);
        else g.draw(id);
      }
      assert.equal(total(g), 108, 'ไพ่หาย seed ' + k);
    }
  }
});
