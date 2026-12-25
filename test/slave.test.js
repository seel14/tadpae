'use strict';
const test = require('node:test');
const assert = require('node:assert');
const slave = require('../games/slave');

const P = (k) => Array.from({ length: k }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const C = (s) => { const [r, su] = s.split('-').map(Number); return { id: `s${r}-${su}`, r, s: su }; };
function setup(hands, opts) {
  const g = new slave.Game(P(hands.length), opts);
  hands.forEach((h, i) => { g.players[i].hand = h.map(C); });
  g.turn = 0; g.mustInclude = null; g.phase = 'play';
  return g;
}
const play = (g, ...ids) => g.act(g.current.id, { type: 'play', cards: ids.map((s) => `s${s}`) });

test('สลาฟ: เทียบชุด ดอก ตองกินเดี่ยว โฟร์กินคู่', () => {
  const b = (a, pile, house = true) => slave.beats(a.map(C), pile && pile.map(C), house);
  assert.ok(b(['5-3'], ['5-2'])); assert.ok(!b(['5-0'], ['5-1'])); assert.ok(b(['15-0'], ['14-3']));
  assert.ok(!b(['6-0', '7-0'], null)); assert.ok(!b(['9-0', '9-1'], ['5-0']));
  assert.ok(b(['3-0', '3-1', '3-2'], ['15-3'])); assert.ok(!b(['3-0', '3-1', '3-2'], ['15-3'], false));
  assert.ok(b(['3-0', '3-1', '3-2', '3-3'], ['15-2', '15-3']));
});

test('สลาฟ: ผ่านครบล้างกอง และคิงตกสวรรค์', () => {
  const g = setup([['5-0', '9-0'], ['4-0', '4-1'], ['6-0', '7-0']]);
  play(g, '5-0'); g.act('p1', { type: 'pass' }); g.act('p2', { type: 'pass' });
  assert.equal(g.pile, null); assert.equal(g.current.id, 'p0');
  assert.throws(() => g.act('p0', { type: 'pass' }), /ต้องลง/);
  const k = setup([['5-0'], ['8-0', '9-0'], ['6-0', '7-0']]);
  k.round = 2; k.lastRanking = ['p1', 'p0', 'p2'];
  play(k, '5-0');
  assert.deepEqual(k.fallen, ['p1']); assert.equal(k.result.ranking.at(-1).id, 'p1');
});

test('สลาฟ: บอตล้วน 2,000 เกม หลายรอบ จบได้ ไพ่ครบ 52 เสมอ', () => {
  for (let n = 0; n < 2000; n++) {
    let seed = n * 17 + 3;
    const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const players = P(2 + (n % 7));
    const g = new slave.Game(players, { rng, rounds: 3, house: n % 4 !== 0 });
    let steps = 0;
    while (!g.isOver()) {
      assert.ok(++steps < 2000, `ค้าง ${n} ${g.phase}`);
      // บางเกมมีคนออกกลางคัน
      if (n % 7 === 0 && steps === 5 + (n % 40) && g.players.length > 1) g.removePlayer(g.players[n % g.players.length].id);
      else if (g.phase === 'roundEnd') g.act(g.players[0].id, { type: 'nextRound' });
      else {
        const m = g.players.map((p) => ({ id: p.id, ...g.botMove(p.id, ['easy', 'normal', 'hard'][n % 3]) })).find((x) => x.action);
        assert.ok(m, `ไม่มีบอตเดิน ${n} ${g.phase}`);
        g.act(m.id, m.action);
      }
      assert.equal(g.players.reduce((s, p) => s + p.hand.length, g.used.length), 52, `ไพ่หาย ${n}`);
    }
  }
});

test('สลาฟ 8 คน: แจกครบ ตำแหน่งและการแลกไพ่ถูก', () => {
  const g = new slave.Game(P(8), { rounds: 3 });
  assert.deepEqual(g.players.map((p) => p.hand.length), [7, 7, 7, 7, 6, 6, 6, 6]);
  g.lastRanking = g.players.map((p) => p.id);
  g.startRound();
  assert.deepEqual(g.pending.map((x) => [x.from, x.to, x.k]), [['p0', 'p7', 2], ['p1', 'p6', 1]]);
  assert.deepEqual([0, 1, 2, 5, 6, 7].map((i) => g.titleOf(i)), ['คิง', 'ควีน', 'ประชาชน', 'ประชาชน', 'รองสลาฟ', 'สลาฟ']);
  assert.throws(() => new slave.Game(P(9)));
});
