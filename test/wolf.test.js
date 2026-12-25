'use strict';
const test = require('node:test');
const assert = require('node:assert');
const wolf = require('../games/wolf');

const P = (k, bot = false) => Array.from({ length: k }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot }));
function fixed(roles, extras = true) {
  let t = 0;
  const g = new wolf.Game(P(roles.length), { extras, now: () => (t += 1000) });
  roles.forEach((r, i) => { g.players[i].role = r; });
  return g;
}
const night = (g, id, target) => g.act(id, { type: 'night', target });

test('หมาป่า: บทบาทตามจำนวนคน', () => {
  for (let n = 5; n <= 12; n++) {
    const g = new wolf.Game(P(n), { extras: true });
    assert.equal(g.wolves.length, n <= 6 ? 1 : n <= 10 ? 2 : 3);
    assert.ok(g.aliveRole('seer') && g.aliveRole('guard'));
  }
  assert.throws(() => new wolf.Game(P(4)));
});

test('หมาป่า: หมอช่วยได้ แม่มด โหวต นายพราน และไม่รั่วความลับ', () => {
  const g = fixed(['wolf', 'seer', 'guard', 'witch', 'hunter', 'villager', 'villager']);
  assert.equal(g.view('p5').players[0].role, null);
  assert.equal(g.view('p5').seen, null);
  night(g, 'p0', 'p5'); night(g, 'p1', 'p0'); night(g, 'p2', 'p5');
  assert.equal(g.phase, 'witch');
  g.act('p3', { type: 'witch', heal: false, poison: null });
  assert.equal(g.phase, 'day'); assert.ok(g.player('p5').alive);
  g.act('p0', { type: 'chat', text: 'สวัสดี' });
  for (const p of g.alive) g.act(p.id, { type: 'ready' });
  assert.equal(g.phase, 'vote');
  for (const p of g.alive) g.act(p.id, { type: 'vote', target: p.id === 'p4' ? 'skip' : 'p4' });
  assert.equal(g.phase, 'hunter');
  g.act('p4', { type: 'shoot', target: 'p0' });
  assert.equal(g.winner, 'village');
});

test('หมาป่า: แต่ละช่วงนับเวลาใหม่ ไม่ทบของช่วงก่อน', () => {
  const g = fixed(['wolf', 'seer', 'guard', 'villager', 'villager'], false);
  night(g, 'p0', 'p3'); night(g, 'p1', 'p0'); night(g, 'p2', 'p4');
  for (const p of g.alive) g.act(p.id, { type: 'ready' });
  assert.ok(g.view('p0').msLeft <= 45000);
});

test('หมาป่า: แชทลับกลางคืน และวิญญาณ', () => {
  const g = fixed(['wolf', 'wolf', 'seer', 'guard', 'villager', 'villager', 'villager'], false);
  g.act('p0', { type: 'chat', text: 'กินใครดี' });
  assert.ok(g.view('p1').chat.some((c) => c.text === 'กินใครดี'));
  assert.ok(!g.view('p4').chat.some((c) => c.text === 'กินใครดี'));
  assert.throws(() => g.act('p4', { type: 'chat', text: 'ฮัลโหล' }), /กลางคืน/);
  g.timeout();
  assert.equal(g.phase, 'day');
});

test('หมาป่า: บอตล้วน 3,000 เกม จบได้ทุกเกม ทุกคำสั่งถูกกติกา', () => {
  const wins = { wolf: 0, village: 0 };
  for (let k = 0; k < 3000; k++) {
    let seed = k * 13 + 5;
    let t = 0;
    const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const n = 5 + (k % 8);
    const g = new wolf.Game(P(n, true), { rng, extras: k % 2 === 0, now: () => (t += 1000) });
    let steps = 0;
    while (!g.isOver()) {
      assert.ok(++steps < 2000, `ค้าง ${k} ${g.phase}`);
      if (k % 9 === 0 && steps === 3 + (k % 30)) { g.removePlayer(g.players[k % n].id); continue; }
      const moves = g.players.map((p) => ({ id: p.id, ...g.botMove(p.id, ['easy', 'normal', 'hard'][k % 3]) })).filter((m) => m.action)
        .sort((a, b) => a.delay - b.delay);
      if (moves.length) g.act(moves[0].id, moves[0].action); else g.timeout();
    }
    wins[g.winner]++;
  }
  console.log('# ชนะ', wins);
});
