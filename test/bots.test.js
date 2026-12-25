'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { games, list: all } = require('../games');
const list = all.filter((g) => ['uno', 'boom'].includes(g.id)); // สลาฟและหมาป่ามีไฟล์ทดสอบของตัวเอง

for (const { id } of list) {
  test(`${id}: บอตล้วน 500 เกม เล่นจนจบ ทุกคำสั่งถูกกติกา`, () => {
    for (let k = 0; k < 500; k++) {
      let seed = k + 1;
      const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
      const players = Array.from({ length: 2 + (k % 3) }, (_, i) => ({ id: 'p' + i, name: 'x' + i }));
      const g = id === 'uno'
        ? new games.uno.Game(players, { rng, target: 0 })
        : new games.boom.Game(players, { rng, now: () => 0 });
      let steps = 0;
      while (!g.isOver()) {
        assert.ok(++steps < 3000, `ค้าง เกมที่ ${k}`);
        const mover = players.map((p) => ({ id: p.id, ...g.botMove(p.id, ['easy', 'normal', 'hard'][k % 3]) })).filter((m) => m.action)
          .sort((a, b) => (a.delay || 1) - (b.delay || 1))[0];
        assert.ok(mover, `ไม่มีบอตเดิน เกมที่ ${k} ช่วง ${g.phase}`);
        g.act(mover.id, mover.action);
      }
    }
  });
}

for (const { id } of list) {
  test(`${id} + การ์ดพิเศษ: บอตล้วน 2,000 เกม จบได้ ไพ่ไม่หาย`, () => {
    const used = new Set();
    for (let k = 0; k < 2000; k++) {
      let seed = k * 31 + 7;
      const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
      const players = Array.from({ length: 2 + (k % 3) }, (_, i) => ({ id: 'p' + i, name: 'x' + i }));
      const g = id === 'uno'
        ? new games.uno.Game(players, { rng, target: 0, extras: true })
        : new games.boom.Game(players, { rng, now: () => 0, extras: true });
      const total = () => g.players.reduce((s, p) => s + p.hand.length, g.deck.length + g.discard.length) + (id === 'boom' && g.phase === 'defuse' ? 1 : 0);
      const all = total();
      let steps = 0;
      while (!g.isOver()) {
        assert.ok(++steps < 4000, `ค้าง เกมที่ ${k}`);
        const mover = players.map((p) => ({ id: p.id, ...g.botMove(p.id, ['easy', 'normal', 'hard'][k % 3]) })).filter((m) => m.action)
          .sort((a, b) => (a.delay || 1) - (b.delay || 1))[0];
        assert.ok(mover, `ไม่มีบอตเดิน เกมที่ ${k} ช่วง ${g.phase}`);
        if (mover.action.type === 'play') {
          const hand = g.players.find((p) => p.id === mover.id).hand;
          for (const cid of mover.action.cards || [mover.action.cardId]) { const c = hand.find((x) => x.id === cid); used.add(c.kind || c.v); }
        }
        g.act(mover.id, mover.action);
        assert.equal(total(), all, `ไพ่หาย เกมที่ ${k}`);
      }
    }
    const want = id === 'uno' ? games.uno.SPECIALS : Object.keys(games.boom.EXTRA_COUNTS);
    assert.deepEqual(want.filter((x) => !used.has(x)), [], 'มีการ์ดพิเศษที่ไม่เคยถูกลง');
  });
}
