'use strict';
// สลาฟ (ไพ่พื้นบ้าน สำรับ 52 ใบ) — กติกาฝั่งเซิร์ฟเวอร์
const RuleError = require('./rule-error');

const SUITS = ['♣', '♦', '♥', '♠']; // เรียงจากเล็กไปใหญ่
const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' }; // 2 ใหญ่สุด
const value = (c) => c.r * 4 + c.s;
const label = (c) => `${RANKS[c.r] || c.r}${SUITS[c.s]}`;
const byValue = (a, b) => value(a) - value(b);
const MAX = 8;
// 4 คนขึ้นไป: คิง ควีน ประชาชน… รองสลาฟ สลาฟ
const titles = (n) => (n === 2 ? ['คิง', 'สลาฟ'] : n === 3 ? ['คิง', 'ประชาชน', 'สลาฟ']
  : ['คิง', 'ควีน', ...Array(n - 4).fill('ประชาชน'), 'รองสลาฟ', 'สลาฟ']);
const buildDeck = () => SUITS.flatMap((_, s) => Array.from({ length: 13 }, (__, i) => ({ id: `s${i + 3}-${s}`, r: i + 3, s })));

// ชุด cards ลงทับ pile ได้ไหม (house = ตองกินเดี่ยว โฟร์กินคู่)
function beats(cards, pile, house) {
  if (!cards.length || cards.length > 4 || cards.some((c) => c.r !== cards[0].r)) return false;
  if (!pile) return true;
  if (cards.length === pile.length) return Math.max(...cards.map(value)) > Math.max(...pile.map(value));
  return !!house && ((pile.length === 1 && cards.length === 3) || (pile.length === 2 && cards.length === 4));
}

class Game {
  constructor(players, { rounds = 3, house = true, rng = Math.random } = {}) {
    if (players.length < 2 || players.length > MAX) throw new RuleError(`ต้องมีผู้เล่น 2–${MAX} คน`);
    this.rng = rng;
    this.house = house;
    this.rounds = rounds;
    this.players = players.map((p) => ({ id: p.id, name: p.name, hand: [], score: 0, passed: false, got: [] }));
    this.round = 0;
    this.lastRanking = [];
    this.events = [];
    this.startRound();
  }

  log(type, text, extra = {}) { this.events.push({ type, text, ...extra }); }
  drainEvents() { return this.events.splice(0); }
  drainPrivates() { return []; }
  player(id) { return this.players.find((p) => p.id === id); }
  get current() { return this.players[this.turn]; }
  done(id) { return this.order.includes(id) || this.fallen.includes(id); }
  get active() { return this.players.filter((p) => !this.done(p.id)); }
  titleOf(i) { return titles(this.players.length)[i]; }

  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  startRound() {
    this.round++;
    const deck = this.shuffle(buildDeck());
    const n = this.players.length;
    const count = n === 2 ? 26 : 52; // 2 คนแจกคนละ 13 ใบ
    for (const p of this.players) { p.hand = []; p.passed = false; p.got = []; }
    for (let i = 0; i < count; i++) this.players[i % n].hand.push(deck[i]);
    for (const p of this.players) p.hand.sort(byValue);
    this.used = deck.slice(count); // ไพ่ที่ไม่อยู่ในมือใคร
    this.order = [];
    this.fallen = [];
    this.pile = null;
    this.result = null;
    this.mustInclude = null;
    this.pending = [];
    this.log('round', `รอบ ${this.round}/${this.rounds} เริ่มแล้ว`);

    const ranking = this.lastRanking.filter((id) => this.player(id));
    if (this.round > 1 && ranking.length === n) return this.startExchange(ranking);

    const lowest = this.players.map((p) => p.hand[0]).sort(byValue)[0];
    this.turn = this.players.findIndex((p) => p.hand[0] === lowest);
    this.mustInclude = lowest.id;
    this.phase = 'play';
    this.log('start', `${this.current.name} ถือ ${label(lowest)} เริ่มก่อน`);
  }

  // สลาฟส่งไพ่ใหญ่สุดให้คิงอัตโนมัติ แล้วคิงเลือกไพ่คืน
  startExchange(ranking) {
    const n = ranking.length;
    const pairs = n >= 4 ? [[0, n - 1, 2], [1, n - 2, 1]] : [[0, n - 1, n === 3 ? 2 : 1]];
    for (const [hi, lo, k] of pairs) {
      const up = this.player(ranking[hi]);
      const down = this.player(ranking[lo]);
      const best = down.hand.splice(-k, k);
      up.hand.push(...best);
      up.hand.sort(byValue);
      up.got = best.map((c) => c.id);
      this.pending.push({ from: up.id, to: down.id, k });
      this.log('tax', `${down.name} ส่งไพ่ใหญ่สุด ${k} ใบให้ ${up.name}`, { fx: 'tax', who: down.id, n: k });
    }
    this.leaderId = ranking[n - 1];
    this.turn = this.players.findIndex((p) => p.id === this.leaderId);
    this.phase = 'exchange';
  }

  pick(p, ids) {
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new RuleError('เลือกไพ่ไม่ถูกต้อง');
    return ids.map((id) => {
      const c = p.hand.find((x) => x.id === id);
      if (!c) throw new RuleError('ไม่มีไพ่ใบนี้');
      return c;
    });
  }

  give(pid, ids) {
    const i = this.pending.findIndex((x) => x.from === pid);
    if (this.phase !== 'exchange' || i < 0) throw new RuleError('ตอนนี้ไม่ต้องแลกไพ่');
    const { to, k } = this.pending[i];
    const p = this.player(pid);
    const cards = this.pick(p, ids);
    if (cards.length !== k) throw new RuleError(`เลือกไพ่ ${k} ใบ`);
    const other = this.player(to);
    p.hand = p.hand.filter((c) => !cards.includes(c));
    other.hand.push(...cards);
    other.hand.sort(byValue);
    other.got = cards.map((c) => c.id);
    this.pending.splice(i, 1);
    this.log('tax', `${p.name} คืนไพ่ ${k} ใบให้ ${other.name}`);
    if (!this.pending.length) this.beginAfterExchange();
  }
  beginAfterExchange() {
    this.phase = 'play';
    this.log('start', `${this.current.name} (สลาฟรอบก่อน) เริ่มก่อน`);
  }

  requireTurn(pid) {
    if (this.phase !== 'play') throw new RuleError('ตอนนี้ลงไพ่ไม่ได้');
    if (this.current.id !== pid) throw new RuleError('ยังไม่ถึงตาคุณ');
    return this.current;
  }

  play(pid, ids) {
    const p = this.requireTurn(pid);
    const cards = this.pick(p, ids).sort(byValue);
    if (!beats(cards, this.pile && this.pile.cards, this.house)) throw new RuleError('ชุดนี้ลงทับไม่ได้');
    if (this.mustInclude && !ids.includes(this.mustInclude)) throw new RuleError('ตาแรกต้องมีไพ่ใบเล็กสุด');
    this.mustInclude = null;
    const bomb = this.pile && cards.length !== this.pile.cards.length;
    p.hand = p.hand.filter((c) => !cards.includes(c));
    p.got = [];
    this.used.push(...cards);
    this.pile = { cards, by: p.id };
    this.log('play', `${p.name} ลง ${cards.map(label).join(' ')}`);
    if (bomb) this.log('bomb', cards.length === 3 ? 'ตองกินเดี่ยว!' : 'โฟร์กินคู่!', { fx: 'bomb', who: p.id });

    if (!p.hand.length) {
      this.order.push(p.id);
      const place = this.order.length - 1;
      this.log('out', `${p.name} หมดมือ ได้เป็น${this.titleOf(place)}`, { fx: 'out', who: p.id, title: this.titleOf(place), n: place });
      const king = this.player(this.lastRanking[0]);
      if (this.house && this.round > 1 && place === 0 && king && king !== p && !this.done(king.id)) {
        this.fallen.push(king.id);
        this.used.push(...king.hand);
        king.hand = [];
        this.log('dethrone', `คิงตกสวรรค์! ${king.name} กลายเป็นสลาฟ`, { fx: 'dethrone', who: king.id });
      }
      if (this.active.length <= 1) return this.endRound();
    }
    this.advance();
  }

  pass(pid) {
    const p = this.requireTurn(pid);
    if (!this.pile) throw new RuleError('คุณเป็นคนเริ่มกอง ต้องลงไพ่');
    p.passed = true;
    this.log('pass', `${p.name} ผ่าน`);
    this.advance();
  }

  // หาคนถัดไป ถ้าวนกลับมาถึงคนลงล่าสุด (หรือไม่เหลือใคร) ให้ล้างกอง
  advance() {
    const n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.turn + k) % n;
      const p = this.players[i];
      if (this.done(p.id) || p.passed) continue;
      this.turn = i;
      if (this.pile && this.pile.by === p.id) this.clear();
      return;
    }
    const from = this.pile ? this.players.findIndex((p) => p.id === this.pile.by) : -1;
    const start = from < 0 ? this.turn : from;
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (!this.done(this.players[i].id)) { this.turn = i; break; }
    }
    this.clear();
  }
  clear() {
    this.pile = null;
    for (const p of this.players) p.passed = false;
    this.log('clear', `ล้างกอง! ${this.current.name} เริ่มใหม่`, { fx: 'clear', who: this.current.id });
  }

  endRound() {
    const ranking = [...this.order, ...this.active.map((p) => p.id), ...this.fallen];
    const n = ranking.length;
    ranking.forEach((id, i) => { this.player(id).score += n - 1 - i; });
    this.lastRanking = ranking;
    this.result = { ranking: ranking.map((id, i) => ({ id, name: this.player(id).name, title: this.titleOf(i), points: n - 1 - i, score: this.player(id).score })) };
    this.pile = null;
    if (this.round >= this.rounds) return this.finish();
    this.phase = 'roundEnd';
  }
  finish() {
    this.phase = 'gameEnd';
    // แต้มเท่ากัน ดูอันดับรอบสุดท้าย
    const place = (p) => (this.lastRanking.indexOf(p.id) + 1) || 9;
    const best = [...this.players].sort((a, b) => b.score - a.score || place(a) - place(b))[0];
    this.winner = best.id;
    this.log('win', `${best.name} ชนะเกม!`, { fx: 'win', who: best.id });
  }

  removePlayer(pid) {
    const i = this.players.findIndex((p) => p.id === pid);
    if (i < 0) return;
    const [p] = this.players.splice(i, 1);
    this.used.push(...p.hand);
    for (const key of ['order', 'fallen', 'lastRanking']) this[key] = this[key].filter((id) => id !== pid);
    this.log('leave', `${p.name} ออกจากเกม`);
    if (this.phase === 'gameEnd') return;
    if (this.players.length < 2) return this.finish();
    const wasCurrent = i === this.turn;
    if (i < this.turn) this.turn--;
    this.turn %= this.players.length;
    if (this.phase === 'exchange') {
      this.pending = this.pending.filter((x) => x.from !== pid && x.to !== pid);
      if (wasCurrent) this.mustInclude = null;
      if (!this.pending.length) this.beginAfterExchange();
    } else if (this.phase === 'play') {
      if (this.mustInclude && !this.players.some((x) => x.hand.some((c) => c.id === this.mustInclude))) this.mustInclude = null;
      if (this.active.length <= 1) return this.endRound();
      if (wasCurrent) { this.turn = (i - 1 + this.players.length) % this.players.length; this.advance(); }
    }
  }

  act(pid, d) {
    switch (d.type) {
      case 'play': return this.play(pid, d.cards);
      case 'pass': return this.pass(pid);
      case 'give': return this.give(pid, d.cards);
      case 'nextRound':
        if (this.phase !== 'roundEnd' || !this.player(pid)) throw new RuleError('ยังเริ่มรอบใหม่ไม่ได้');
        return this.startRound();
      default: throw new RuleError('คำสั่งไม่ถูกต้อง');
    }
  }

  isOver() { return this.phase === 'gameEnd'; }
  deadline() { return null; }
  timeout() {}
  waitingOn() {
    if (this.phase === 'exchange') return this.pending[0].from;
    return this.phase === 'play' ? this.current.id : null;
  }
  autoAct() {
    if (this.phase === 'exchange') {
      const { from, k } = this.pending[0];
      this.give(from, this.player(from).hand.slice(0, k).map((c) => c.id));
    } else if (this.phase === 'play') {
      if (this.pile) this.pass(this.current.id);
      else this.play(this.current.id, [this.current.hand[0].id]);
    } else if (this.phase === 'roundEnd') this.startRound();
  }

  botMove(pid, level = 'hard') {
    const p = this.player(pid);
    if (!p) return null;
    const ids = (cards) => cards.map((c) => c.id);
    const any = (a) => a[Math.floor(this.rng() * a.length)];
    if (this.phase === 'exchange') {
      const x = this.pending.find((e) => e.from === pid);
      return x ? { action: { type: 'give', cards: ids(level === 'easy' ? this.shuffle([...p.hand]).slice(0, x.k) : p.hand.slice(0, x.k)) } } : null;
    }
    if (this.phase !== 'play' || this.current.id !== pid) return null;
    const groups = [...new Set(p.hand.map((c) => c.r))].map((r) => p.hand.filter((c) => c.r === r));
    const play = (cards) => ({ action: { type: 'play', cards: ids(cards) } });
    const pass = { action: { type: 'pass' } };

    if (!this.pile) {
      if (this.mustInclude) return play(groups.find((g) => g.some((c) => c.id === this.mustInclude)));
      if (level === 'easy') { const g = any(groups); return play(g.slice(0, 1 + Math.floor(this.rng() * g.length))); }
      return play(groups[0]); // ทิ้งชุดเล็กสุดทั้งชุด
    }

    const pile = this.pile.cards;
    const options = [];
    for (const g of groups) {
      const sizes = [pile.length];
      if (this.house && pile.length === 1) sizes.push(3);
      if (this.house && pile.length === 2) sizes.push(4);
      for (const size of sizes) {
        for (let at = 0; at + size <= g.length; at++) {
          const cards = g.slice(at, at + size);
          if (beats(cards, pile, this.house)) { options.push({ cards, broke: g.length > size, bomb: size !== pile.length, r: g[0].r }); break; }
        }
      }
    }
    if (!options.length) return pass;
    if (level === 'easy') return this.rng() < 0.3 ? pass : play(any(options).cards);
    const plain = options.filter((o) => !o.bomb);
    if (level === 'normal') return play((plain[0] || options[0]).cards);
    // โหด: ไม่แตกชุด เก็บ 2 กับระเบิดไว้ จนคู่แข่งใกล้หมด
    const danger = this.active.some((x) => x.id !== pid && x.hand.length <= 4) || p.hand.length <= 5;
    const good = plain.filter((o) => !o.broke && (danger || o.r < 15));
    if (good.length) return play(good[0].cards);
    if (danger) return play((plain[0] || options[0]).cards);
    const cheap = plain.find((o) => o.r < 11);
    return cheap ? play(cheap.cards) : pass;
  }

  view(pid) {
    const me = this.player(pid);
    const x = this.pending.find((e) => e.from === pid);
    const ranking = this.lastRanking;
    return {
      phase: this.phase,
      round: this.round,
      rounds: this.rounds,
      house: this.house,
      turn: this.phase === 'play' ? this.current.id : null,
      pile: this.pile && { cards: this.pile.cards, by: this.pile.by },
      players: this.players.map((p) => {
        const at = this.order.indexOf(p.id);
        const title = at >= 0 ? this.titleOf(at) : this.fallen.includes(p.id) ? this.titleOf(this.players.length - 1)
          : this.round > 1 && ranking.includes(p.id) ? this.titleOf(ranking.indexOf(p.id)) : '';
        return { id: p.id, name: p.name, count: p.hand.length, score: p.score, passed: p.passed, done: this.done(p.id), title };
      }),
      hand: me ? me.hand : [],
      got: me ? me.got : [],
      mustInclude: this.mustInclude,
      give: x ? { k: x.k, to: this.player(x.to).name } : null,
      waiting: this.pending.map((e) => this.player(e.from).name),
      result: this.result,
      winner: this.winner || null,
    };
  }
}

const meta = {
  id: 'slave', name: 'สลาฟ', tagline: 'ทิ้งไพ่ให้หมดก่อน ชิงตำแหน่งคิง', min: 2, max: MAX, order: 3,
  extrasLabel: 'กติกาเสริม: ตองกินเดี่ยว โฟร์กินคู่ คิงตกสวรรค์',
  options: [{ value: 3, label: 'เล่น 3 รอบ' }, { value: 5, label: 'เล่น 5 รอบ' }, { value: 1, label: 'รอบเดียวจบ' }],
};
const create = (players, option, { extras = false } = {}) => new Game(players, { rounds: [1, 3, 5].includes(option) ? option : 3, house: extras });

module.exports = { meta, create, Game, beats, buildDeck };
