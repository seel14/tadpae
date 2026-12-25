'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Game, COUNTS } = require('../games/boom');

let n = 0;
const C = (kind) => ({ id: 't' + (n++), kind });
function setup(hands) {
  let clock = 0;
  const g = new Game(hands.map((_, i) => ({ id: 'p' + i, name: 'P' + i })), { now: () => clock });
  g.turn = 0;
  hands.forEach((h, i) => { g.players[i].hand = h.map(C); });
  g.tickTo = (t) => { clock = t; g.timeout(); };
  return g;
}
const ids = (g, i, kind, k = 1) => g.players[i].hand.filter((c) => c.kind === kind).slice(0, k).map((c) => c.id);
const passAll = (g) => { for (const p of g.alive) if (g.phase === 'window' && p.id !== g.pending.lastBy) g.act(p.id, { type: 'pass' }); };
const total = (g) => g.deck.length + g.discard.length + g.players.reduce((s, p) => s + p.hand.length, 0) + (g.phase === 'defuse' ? 1 : 0);

test('แจกคนละ 5 ใบมีกรรไกร ประทัด = คน - 1', () => {
  for (const k of [2, 3, 4]) {
    const g = new Game(Array.from({ length: k }, (_, i) => ({ id: 'p' + i, name: 'x' })));
    assert.ok(g.players.every((p) => p.hand.length === 5 && p.hand.some((c) => c.kind === 'defuse')));
    assert.equal(g.deck.filter((c) => c.kind === 'bomb').length, k - 1);
  }
});

test('โยนงานซ้อนได้ 2 → 4', () => {
  const g = setup([['attack'], ['attack'], ['skip']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'attack') }); passAll(g);
  assert.equal(g.current.id, 'p1'); assert.equal(g.turnsLeft, 2);
  g.act('p1', { type: 'play', cards: ids(g, 1, 'attack') }); passAll(g);
  assert.equal(g.current.id, 'p2'); assert.equal(g.turnsLeft, 4);
  g.act('p2', { type: 'play', cards: ids(g, 2, 'skip') }); passAll(g);
  assert.equal(g.turnsLeft, 3);
});

test('ไม่ได้จ้ะ ยกเลิก และค้านซ้อนได้ หมดเวลาแล้วคำสั่งทำงาน', () => {
  let g = setup([['skip'], ['nope']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'skip') }); g.act('p1', { type: 'nope' }); passAll(g);
  assert.equal(g.current.id, 'p0');
  g = setup([['skip', 'nope'], ['nope']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'skip') }); g.act('p1', { type: 'nope' }); g.act('p0', { type: 'nope' });
  g.tickTo(1e6); assert.equal(g.current.id, 'p1');
});

test('คู่ / ตอง / ห้าใบ / ขอหน่อย', () => {
  let g = setup([['frog', 'frog'], ['defuse']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'frog', 2), target: 'p1' }); passAll(g);
  assert.equal(g.players[0].hand[0].kind, 'defuse');
  g = setup([['fish', 'fish', 'fish'], ['skip', 'nope']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'fish', 3), target: 'p1', want: 'nope' }); passAll(g);
  assert.deepEqual(g.players[0].hand.map((c) => c.kind), ['nope']);
  g = setup([['fish', 'frog', 'crane', 'boat', 'rabbit'], []]);
  const old = C('defuse'); g.discard = [old];
  g.act('p0', { type: 'play', cards: g.players[0].hand.map((c) => c.id), pick: old.id }); passAll(g);
  assert.equal(g.players[0].hand[0].id, old.id);
  g = setup([['favor'], ['skip']]);
  g.act('p0', { type: 'play', cards: ids(g, 0, 'favor'), target: 'p1' }); passAll(g);
  g.act('p1', { type: 'give', cardId: g.players[1].hand[0].id });
  assert.equal(g.players[0].hand[0].kind, 'skip');
});

test('โดนประทัด: มีกรรไกรซ่อนกลับได้ ไม่มีตกรอบ', () => {
  const g = setup([['defuse'], []]);
  g.deck.push(C('bomb'));
  g.act('p0', { type: 'draw' }); assert.equal(g.phase, 'defuse');
  g.act('p0', { type: 'insert', pos: 0 }); assert.equal(g.deck.at(-1).kind, 'bomb');
  g.act('p1', { type: 'draw' }); assert.equal(g.winner, 'p0');
});

test('view ไม่รั่วกองจั่วและไพ่คนอื่น', () => {
  const g = setup([['skip'], ['nope']]);
  const s = JSON.stringify(g.view('p0'));
  assert.ok(!s.includes(g.players[1].hand[0].id + '"'));
  assert.ok(!('deck' in g.view('p0')));
});

test('จำลอง 3,000 เกมรวมคนออกกลางคัน: จบได้ ไพ่ไม่หาย', () => {
  for (let k = 0; k < 3000; k++) {
    let seed = k + 1; let clock = 0;
    const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const g = new Game(Array.from({ length: 2 + (k % 3) }, (_, i) => ({ id: 'p' + i, name: 'x' })), { rng, now: () => clock });
    const all = total(g);
    let steps = 0;
    while (!g.isOver()) {
      assert.ok(++steps < 2000, 'ค้าง ' + k);
      if (rng() < 0.01) g.removePlayer(g.alive[Math.floor(rng() * g.alive.length)].id);
      else if (g.phase === 'window') {
        const p = g.alive[Math.floor(rng() * g.alive.length)];
        if (rng() < 0.4 && p.id !== g.pending.lastBy && p.hand.some((c) => c.kind === 'nope')) g.act(p.id, { type: 'nope' });
        else if (rng() < 0.5) g.act(p.id, { type: 'pass' });
        else { clock += 7000; g.timeout(); }
      } else if (g.phase === 'turn' && rng() < 0.6) {
        const p = g.current;
        const by = {};
        p.hand.forEach((c) => (by[c.kind] ||= []).push(c.id));
        const groups = Object.values(by);
        const others = g.alive.filter((x) => x !== p && x.hand.length);
        const opts = [];
        for (const [kind, list] of Object.entries(by)) {
          if (['attack', 'skip', 'shuffle', 'future'].includes(kind)) opts.push({ cards: [list[0]] });
          if (kind === 'favor' && others.length) opts.push({ cards: [list[0]], target: others[0].id });
          if (list.length >= 2 && others.length) opts.push({ cards: list.slice(0, 2), target: others[0].id });
          if (list.length >= 3 && others.length) opts.push({ cards: list.slice(0, 3), target: others[0].id, want: 'skip' });
        }
        const pickable = g.discard.find((c) => c.kind !== 'bomb');
        if (groups.length >= 5 && pickable) opts.push({ cards: groups.slice(0, 5).map((l) => l[0]), pick: pickable.id });
        if (opts.length) g.act(p.id, { type: 'play', ...opts[Math.floor(rng() * opts.length)] });
        else g.autoAct();
      } else g.autoAct();
      assert.equal(total(g), all, 'ไพ่หาย ' + k);
      if (!g.isOver()) assert.equal(g.deck.filter((c) => c.kind === 'bomb').length + (g.phase === 'defuse' ? 1 : 0), g.alive.length - 1, 'ประทัดผิด ' + k);
    }
  }
});
