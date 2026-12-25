'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { games, list } = require('../games');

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
