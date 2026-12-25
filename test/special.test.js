'use strict';
const test = require('node:test');
const assert = require('node:assert');
const uno = require('../games/uno');
const boom = require('../games/boom');

const P = (k) => Array.from({ length: k }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
let n = 0;

function u(hands) {
  const g = new uno.Game(P(hands.length), { target: 0, extras: true });
  g.turn = 0; g.dir = 1; g.phase = 'play'; g.color = 'r';
  g.discard = [{ id: 'top', c: 'r', v: '1' }];
  hands.forEach((h, i) => { g.players[i].hand = h.map((s) => ({ id: 'u' + (n++), c: s[0], v: s.slice(1) })); });
  return g;
}
const playFirst = (g, color, target) => g.act(g.current.id, { type: 'play', cardId: g.current.hand[0].id, color, target });
const sizes = (g) => g.players.map((p) => p.hand.length);

test('ตัดแปะ: ทิ้งยกสี / ข้ามทุกคน / +6', () => {
  let g = u([['rda', 'r2', 'r3', 'b4', 'b5'], ['g1'], ['g2']]);
  playFirst(g);
  assert.deepEqual(g.players[0].hand.map((c) => c.c), ['b', 'b']);
  assert.equal(g.top.v, 'da'); assert.equal(g.current.id, 'p1');
  g = u([['rse', 'r2'], ['g1'], ['g2']]); playFirst(g); assert.equal(g.current.id, 'p0');
  g = u([['wwd6', 'r2'], ['g1'], ['g2']]); playFirst(g, 'b');
  assert.deepEqual(sizes(g), [1, 7, 1]); assert.equal(g.current.id, 'p2');
});

test('ตัดแปะ: สลับมือ / เขย่ารวม / ใบสุดท้ายชนะเลย', () => {
  let g = u([['wswap', 'r2', 'r3', 'r4'], ['g1'], ['g2', 'g3']]);
  assert.throws(() => playFirst(g, 'g'), /เลือกคน/);
  playFirst(g, 'g', 'p1');
  assert.deepEqual(sizes(g), [1, 3, 2]); assert.equal(g.unoTarget, 'p0');
  g = u([['wshuf', 'r2'], ['g1', 'g2', 'g3'], ['b1', 'b2']]); playFirst(g, 'b');
  assert.equal(sizes(g).reduce((a, b) => a + b), 6); assert.deepEqual(sizes(g), [2, 2, 2]);
  g = u([['wswap'], ['g1']]); playFirst(g, 'g'); assert.equal(g.phase, 'gameEnd');
});

function b(hands) {
  const g = new boom.Game(P(hands.length), { now: () => 0, extras: true });
  g.turn = 0;
  hands.forEach((h, i) => { g.players[i].hand = h.map((kind) => ({ id: 'k' + (n++), kind })); });
  return g;
}
const lay = (g, i, count = 1, extra = {}) => {
  g.act('p' + i, { type: 'play', cards: g.players[i].hand.slice(0, count).map((c) => c.id), ...extra });
  for (const p of g.alive) if (g.phase === 'window' && p.id !== g.pending.lastBy) g.act(p.id, { type: 'pass' });
};

test('ประทัดซ่อน: ย้อนรอย ชี้เป้า เผ่นเลย พลิกกอง ล้วงก้นกอง', () => {
  let g = b([['reverse'], ['skip'], ['skip']]); lay(g, 0); assert.equal(g.current.id, 'p2');
  g = b([['target'], [], []]); lay(g, 0, 1, { target: 'p2' }); assert.equal(g.current.id, 'p2'); assert.equal(g.turnsLeft, 2);
  g = b([['super'], [], []]); g.turnsLeft = 4; lay(g, 0); assert.equal(g.current.id, 'p1'); assert.equal(g.turnsLeft, 1);
  g = b([['swapdeck'], []]); const [first, last] = [g.deck[0], g.deck.at(-1)]; lay(g, 0);
  assert.equal(g.deck.at(-1), first); assert.equal(g.deck[0], last);
  g = b([['bottom'], []]); g.deck.unshift({ id: 'low', kind: 'nope' }); lay(g, 0);
  assert.equal(g.players[0].hand[0].id, 'low'); assert.equal(g.current.id, 'p1');
});

test('ประทัดซ่อน: จัดคิว และกระดาษเปล่า', () => {
  let g = b([['alter'], []]); lay(g, 0);
  assert.equal(g.phase, 'alter'); assert.equal(g.view('p1').peek, null);
  const order = g.view('p0').peek.map((c) => c.id).reverse();
  g.act('p0', { type: 'arrange', order });
  assert.deepEqual(g.deck.slice(-3).reverse().map((c) => c.id), order);
  g = b([['feral', 'frog'], ['nope']]); lay(g, 0, 2, { target: 'p1' });
  assert.equal(g.players[0].hand[0].kind, 'nope');
  g = b([['feral', 'skip'], ['nope']]);
  assert.throws(() => lay(g, 0, 2, { target: 'p1' }), /ชุดนี้/);
});
