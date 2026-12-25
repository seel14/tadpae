'use strict';
// ประทัดซ่อน! — จั่วไพ่โดยไม่ให้โดนประทัด คนสุดท้ายที่รอดชนะ
const RuleError = require('./rule-error');

const NOPE_MS = 6000;
const ANIMALS = ['crane', 'frog', 'fish', 'rabbit', 'boat'];
const NAME = {
  bomb: 'ประทัด', defuse: 'กรรไกรตัดชนวน', attack: 'โยนงาน', skip: 'ย่องผ่าน', favor: 'ขอหน่อย',
  shuffle: 'เขย่ากอง', future: 'ส่องกล้อง', nope: 'ไม่ได้จ้ะ',
  reverse: 'ย้อนรอย', bottom: 'ล้วงก้นกอง', target: 'ชี้เป้า', alter: 'จัดคิว', super: 'เผ่นเลย', swapdeck: 'พลิกกอง', feral: 'กระดาษเปล่า',
  crane: 'นกพับ', frog: 'กบพับ', fish: 'ปลาพับ', rabbit: 'กระต่ายพับ', boat: 'เรือพับ',
};
const COUNTS = { attack: 4, skip: 4, favor: 4, shuffle: 4, future: 5, nope: 5, crane: 4, frog: 4, fish: 4, rabbit: 4, boat: 4 };
// การ์ดเสริม (กลไกแบบภาคเสริมของเกมแมวระเบิด)
const EXTRA_COUNTS = { reverse: 3, bottom: 3, target: 2, alter: 3, super: 1, swapdeck: 2, feral: 4 };
const SINGLE = ['attack', 'skip', 'favor', 'shuffle', 'future', 'reverse', 'bottom', 'target', 'alter', 'super', 'swapdeck'];
const NEED_TARGET = ['favor', 'pair', 'triple', 'target'];
// กระดาษเปล่าใช้แทนสัตว์ตัวไหนก็ได้ในคู่/ตอง
const isMatch = (cards) => {
  const real = new Set(cards.filter((c) => c.kind !== 'feral').map((c) => c.kind));
  if (!real.size) return true;
  return real.size === 1 && (cards.every((c) => c.kind !== 'feral') || ANIMALS.includes([...real][0]));
};

class Game {
  constructor(players, { rng = Math.random, now = Date.now, extras = false } = {}) {
    this.extras = extras;
    this.dir = 1;
    if (players.length < 2 || players.length > 4) throw new RuleError('ต้องมีผู้เล่น 2–4 คน');
    this.rng = rng;
    this.now = now;
    this.events = [];
    this.privates = [];
    let n = 0;
    const card = (kind) => ({ id: 'b' + (n++), kind });
    const pile = [];
    for (const [kind, count] of Object.entries(extras ? { ...COUNTS, ...EXTRA_COUNTS } : COUNTS)) for (let i = 0; i < count; i++) pile.push(card(kind));
    this.shuffle(pile);
    this.players = players.map((p) => ({ id: p.id, name: p.name, alive: true, hand: [...pile.splice(0, 4), card('defuse')] }));
    for (let i = 0; i < 2; i++) pile.push(card('defuse'));
    for (let i = 0; i < players.length - 1; i++) pile.push(card('bomb'));
    this.deck = this.shuffle(pile); // ใบบนสุด = ท้าย array
    this.discard = [];
    this.turn = Math.floor(rng() * players.length);
    this.turnsLeft = 1;
    this.attacked = false;
    this.phase = 'turn';
    this.pending = null;
    this.winner = null;
    this.log('round', `เริ่มเกม! ${this.current.name} ได้เล่นก่อน`);
  }

  log(type, text, extra = {}) { this.events.push({ type, text, ...extra }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  drainPrivates() { const p = this.privates; this.privates = []; return p; }
  tell(to, title, cards = []) { this.privates.push({ to, title, cards: cards.map((c) => ({ ...c })) }); }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  get current() { return this.players[this.turn]; }
  get alive() { return this.players.filter((p) => p.alive); }
  player(pid) {
    const p = this.players.find((x) => x.id === pid);
    if (!p) throw new RuleError('ไม่พบผู้เล่น');
    return p;
  }
  living(pid) {
    const p = this.player(pid);
    if (!p.alive) throw new RuleError('คุณตกรอบแล้ว');
    return p;
  }
  nextPlayer() {
    do { this.turn = (this.turn + this.dir + this.players.length) % this.players.length; } while (!this.current.alive);
  }
  passTurnOn(turns = 1, attacked = false) {
    this.nextPlayer();
    this.turnsLeft = turns;
    this.attacked = attacked;
    this.phase = 'turn';
    this.pending = null;
  }
  endOneTurn() {
    if (this.turnsLeft > 1) { this.turnsLeft--; this.phase = 'turn'; this.pending = null; }
    else this.passTurnOn();
  }

  // ---------- การกระทำ ----------
  act(pid, d) {
    if (this.phase === 'gameEnd') throw new RuleError('เกมจบแล้ว');
    const p = this.living(pid);
    switch (d.type) {
      case 'play': return this.play(p, d);
      case 'draw': return this.draw(p);
      case 'nope': return this.nope(p);
      case 'pass': return this.pass(p);
      case 'give': return this.give(p, d.cardId);
      case 'insert': return this.insert(p, d.pos);
      case 'arrange': return this.arrange(p, d.order);
      default: throw new RuleError('คำสั่งไม่ถูกต้อง');
    }
  }

  requireTurn(p, phase = 'turn') {
    if (this.current !== p) throw new RuleError('ยังไม่ถึงตาคุณ');
    if (this.phase !== phase) throw new RuleError('ทำแบบนั้นตอนนี้ไม่ได้');
  }

  play(p, { cards, target, want, pick }) {
    this.requireTurn(p);
    if (!Array.isArray(cards) || new Set(cards).size !== cards.length) throw new RuleError('เลือกไพ่ก่อน');
    const chosen = cards.map((id) => p.hand.find((c) => c.id === id));
    if (!chosen.length || chosen.includes(undefined)) throw new RuleError('คุณไม่มีไพ่ใบนี้');
    const kinds = new Set(chosen.map((c) => c.kind));
    let type;
    if (chosen.length === 1 && SINGLE.includes(chosen[0].kind)) type = chosen[0].kind;
    else if (chosen.length === 2 && isMatch(chosen)) type = 'pair';
    else if (chosen.length === 3 && isMatch(chosen)) type = 'triple';
    else if (chosen.length === 5 && kinds.size === 5) type = 'five';
    else throw new RuleError('ชุดนี้ลงไม่ได้ (ใบสั่ง 1 ใบ, คู่, ตอง หรือต่างกัน 5 ใบ)');

    const action = { type, from: p.id, target: null, want: null, pick: null };
    if (NEED_TARGET.includes(type)) {
      const t = this.players.find((x) => x.id === target);
      if (!t || !t.alive || t === p) throw new RuleError('เลือกเพื่อนก่อน');
      if (type !== 'target' && !t.hand.length) throw new RuleError('เพื่อนคนนั้นไม่มีไพ่แล้ว');
      action.target = t.id;
    }
    if (type === 'triple') {
      if (!NAME[want] || want === 'bomb') throw new RuleError('เลือกไพ่ที่จะขอ');
      action.want = want;
    }
    if (type === 'five') {
      if (!this.discard.some((c) => c.id === pick && c.kind !== 'bomb')) throw new RuleError('เลือกไพ่จากกองทิ้ง');
      action.pick = pick;
    }
    p.hand = p.hand.filter((c) => !cards.includes(c.id));
    this.discard.push(...chosen);
    this.pending = { ...action, nopes: 0, lastBy: p.id, passed: [], until: this.now() + NOPE_MS };
    this.phase = 'window';
    const label = type === 'pair' ? 'ไพ่คู่' : type === 'triple' ? `ไพ่ตอง (ขอ ${NAME[want]})` : type === 'five' ? 'ชุด 5 ใบ' : NAME[type];
    const at = action.target ? ` ใส่ ${this.player(action.target).name}` : '';
    this.log('play', `${p.name} ลง ${label}${at}`, { by: p.id });
  }

  nope(p) {
    if (this.phase !== 'window') throw new RuleError('ช้าไปแล้ว');
    if (this.pending.lastBy === p.id) throw new RuleError('ค้านของตัวเองไม่ได้');
    const i = p.hand.findIndex((c) => c.kind === 'nope');
    if (i < 0) throw new RuleError('คุณไม่มีไพ่ ไม่ได้จ้ะ');
    this.discard.push(...p.hand.splice(i, 1));
    Object.assign(this.pending, { nopes: this.pending.nopes + 1, lastBy: p.id, passed: [], until: this.now() + NOPE_MS });
    this.log('nope', `${p.name}: "ไม่ได้จ้ะ!"`, { fx: 'nope', who: p.id });
  }

  pass(p) {
    if (this.phase !== 'window') return;
    if (!this.pending.passed.includes(p.id)) this.pending.passed.push(p.id);
    this.checkAllPassed();
  }
  checkAllPassed() {
    const waiting = this.alive.filter((p) => p.id !== this.pending.lastBy && !this.pending.passed.includes(p.id));
    if (!waiting.length) this.resolve();
  }
  deadline() { return this.phase === 'window' ? this.pending.until : null; }
  timeout() { if (this.phase === 'window' && this.now() >= this.pending.until) this.resolve(); }

  resolve() {
    const a = this.pending;
    const from = this.player(a.from);
    const target = a.target ? this.player(a.target) : null;
    this.pending = null;
    this.phase = 'turn';
    if (a.nopes % 2) return this.log('nope', 'คำสั่งถูกยกเลิก');
    const move = (card, src, dst) => dst.push(...src.splice(src.indexOf(card), 1));
    switch (a.type) {
      case 'skip': this.log('skip', `${from.name} ย่องผ่าน`, { fx: 'sneak', who: from.id }); this.endOneTurn(); break;
      case 'super': this.log('skip', `${from.name} เผ่นเลย ไม่ต้องจั่วสักตา`, { fx: 'sneak', who: from.id }); this.passTurnOn(); break;
      case 'reverse': this.dir *= -1; this.log('rev', 'ย้อนรอย! สลับทิศ', { fx: 'reverse' }); this.endOneTurn(); break;
      case 'bottom': this.log('draw', `${from.name} ล้วงจากก้นกอง`); this.draw(from, true); break;
      case 'swapdeck': {
        const d = this.deck;
        if (d.length > 1) [d[0], d[d.length - 1]] = [d[d.length - 1], d[0]];
        this.log('shuffle', 'พลิกกอง! ใบบนสุดกับล่างสุดสลับกัน', { fx: 'shuffle' });
        break;
      }
      case 'alter': this.phase = 'alter'; this.pending = a; break;
      case 'target': {
        const turns = this.attacked ? this.turnsLeft + 2 : 2;
        this.passTurnOn(turns, true);
        this.turn = this.players.indexOf(target);
        this.log('attack', `${target.name} โดนชี้เป้า ต้องเล่น ${turns} ตา`, { fx: 'attack', n: turns, who: target.id });
        break;
      }
      case 'attack': {
        const turns = this.attacked ? this.turnsLeft + 2 : 2;
        this.passTurnOn(turns, true);
        this.log('attack', `${this.current.name} ต้องเล่น ${turns} ตา`, { fx: 'attack', n: turns, who: this.current.id });
        break;
      }
      case 'shuffle': this.shuffle(this.deck); this.log('shuffle', 'เขย่ากองใหม่แล้ว', { fx: 'shuffle' }); break;
      case 'future': this.tell(from.id, 'ไพ่บนสุดของกอง (ซ้ายจั่วก่อน)', this.deck.slice(-3).reverse()); break;
      case 'favor':
        if (target.hand.length) { this.phase = 'favor'; this.pending = a; }
        break;
      case 'pair':
        if (target.hand.length) {
          const card = target.hand[Math.floor(this.rng() * target.hand.length)];
          move(card, target.hand, from.hand);
          this.tell(from.id, `คุณหยิบได้จาก ${target.name}`, [card]);
          this.tell(target.id, `${from.name} หยิบไพ่คุณไป`, [card]);
          this.log('take', `${from.name} หยิบไพ่ ${target.name} 1 ใบ`, { fx: 'steal', who: target.id });
        }
        break;
      case 'triple': {
        const card = target.hand.find((c) => c.kind === a.want);
        if (card) { move(card, target.hand, from.hand); this.log('take', `${from.name} ได้ ${NAME[a.want]} จาก ${target.name}`, { fx: 'steal', who: target.id }); }
        else this.log('take', `${target.name} ไม่มี ${NAME[a.want]}`);
        break;
      }
      case 'five': {
        const card = this.discard.find((c) => c.id === a.pick);
        if (card) { move(card, this.discard, from.hand); this.log('take', `${from.name} เก็บ ${NAME[card.kind]} จากกองทิ้ง`); }
        break;
      }
    }
  }

  give(p, cardId) {
    if (this.phase !== 'favor' || this.pending.target !== p.id) throw new RuleError('ไม่มีใครขอไพ่คุณ');
    const i = p.hand.findIndex((c) => c.id === cardId);
    if (i < 0) throw new RuleError('คุณไม่มีไพ่ใบนี้');
    const [card] = p.hand.splice(i, 1);
    const to = this.player(this.pending.from);
    to.hand.push(card);
    this.tell(to.id, `${p.name} ให้ไพ่คุณ`, [card]);
    this.log('take', `${p.name} ให้ไพ่ ${to.name} 1 ใบ`);
    this.phase = 'turn';
    this.pending = null;
  }

  arrange(p, order) {
    this.requireTurn(p, 'alter');
    const top = this.deck.slice(-3).reverse();
    if (!Array.isArray(order) || order.length !== top.length || new Set(order).size !== top.length
      || !order.every((id) => top.some((c) => c.id === id))) throw new RuleError('เรียงไพ่ไม่ถูกต้อง');
    this.deck.splice(this.deck.length - top.length, top.length, ...order.map((id) => top.find((c) => c.id === id)).reverse());
    this.phase = 'turn';
    this.pending = null;
    this.log('future', `${p.name} จัดคิวไพ่บนกองแล้ว`);
  }

  draw(p, fromBottom = false) {
    this.requireTurn(p);
    const card = fromBottom ? this.deck.shift() : this.deck.pop();
    if (card.kind !== 'bomb') {
      p.hand.push(card);
      this.log('draw', `${p.name} จั่วไพ่`);
      return this.endOneTurn();
    }
    const i = p.hand.findIndex((c) => c.kind === 'defuse');
    if (i >= 0) {
      this.discard.push(...p.hand.splice(i, 1));
      this.phase = 'defuse';
      this.pending = { type: 'defuse', from: p.id, bomb: card };
      this.log('defuse', `${p.name} เจอประทัด! ตัดชนวนทันพอดี`, { fx: 'defuse', who: p.id });
      return;
    }
    p.alive = false;
    this.discard.push(...p.hand.splice(0), card);
    this.log('boom', `ปัง! ${p.name} โดนประทัด ตกรอบ`, { fx: 'boom', who: p.id });
    if (!this.checkWinner()) this.passTurnOn();
  }

  // pos: 0 = บนสุด
  insert(p, pos) {
    this.requireTurn(p, 'defuse');
    if (!Number.isInteger(pos) || pos < 0 || pos > this.deck.length) throw new RuleError('ตำแหน่งไม่ถูกต้อง');
    this.deck.splice(this.deck.length - pos, 0, this.pending.bomb);
    this.log('defuse', `${p.name} ซ่อนประทัดกลับเข้ากองแล้ว`);
    this.endOneTurn();
  }

  checkWinner() {
    if (this.alive.length > 1) return false;
    if (this.phase === 'defuse') this.discard.push(this.pending.bomb);
    this.phase = 'gameEnd';
    this.pending = null;
    this.winner = this.alive[0] ? this.alive[0].id : null;
    if (this.winner) this.log('win', `${this.alive[0].name} รอดคนสุดท้าย ชนะ!`, { fx: 'win', who: this.winner });
    return true;
  }

  removePlayer(pid) {
    const p = this.players.find((x) => x.id === pid);
    if (!p || !p.alive) return;
    const wasCurrent = this.current === p;
    p.alive = false;
    this.discard.push(...p.hand.splice(0));
    // ประทัดในกองต้องเท่ากับคนที่เหลือลบหนึ่ง
    if (wasCurrent && this.phase === 'defuse') { this.discard.push(this.pending.bomb); this.phase = 'turn'; }
    else {
      const i = this.deck.findIndex((c) => c.kind === 'bomb');
      if (i >= 0) this.discard.push(...this.deck.splice(i, 1));
    }
    this.log('leave', `${p.name} ออกจากเกม`);
    if (this.phase === 'gameEnd' || this.checkWinner()) return;
    if (wasCurrent) return this.passTurnOn();
    if (this.pending && (this.pending.from === pid || this.pending.target === pid)) { this.phase = 'turn'; this.pending = null; }
    else if (this.phase === 'window') this.checkAllPassed();
  }

  isOver() { return this.phase === 'gameEnd'; }
  waitingOn() {
    if (['turn', 'defuse', 'alter'].includes(this.phase)) return this.current.id;
    return this.phase === 'favor' ? this.pending.target : null;
  }
  autoAct() {
    const id = this.waitingOn();
    if (!id) return;
    const p = this.player(id);
    if (this.phase === 'turn') this.draw(p);
    else if (this.phase === 'alter') this.arrange(p, this.deck.slice(-3).reverse().map((c) => c.id));
    else if (this.phase === 'defuse') this.insert(p, Math.floor(this.rng() * (this.deck.length + 1)));
    else this.give(p, p.hand[Math.floor(this.rng() * p.hand.length)].id);
  }

  // บอตใช้เฉพาะไพ่ในมือตัวเองกับข้อมูลที่ทุกคนเห็น ไม่แอบดูกองจั่ว
  botMove(pid, level = 'hard') {
    const p = this.players.find((x) => x.id === pid);
    if (!p || !p.alive || this.phase === 'gameEnd') return null;
    const pick = (list) => list[Math.floor(this.rng() * list.length)];
    const of = (kind) => p.hand.find((c) => c.kind === kind);
    const easy = level === 'easy';
    const hard = level === 'hard';
    const a = this.pending;
    if (this.phase === 'window') {
      if (a.lastBy === pid || a.passed.includes(pid)) return null;
      const cancelled = a.nopes % 2 === 1;
      const hitsMe = a.target === pid || (a.type === 'attack' && this.players[this.turn].id !== pid && this.alive.length === 2);
      const wanted = (hitsMe && !cancelled) || (a.from === pid && cancelled);
      return { action: { type: of('nope') && wanted && this.rng() < (easy ? 0 : hard ? 0.7 : 0.3) ? 'nope' : 'pass' } };
    }
    if (this.waitingOn() !== pid) return null;
    if (this.phase === 'defuse') {
      const pos = hard && this.rng() < 0.4 ? 0 : Math.floor(this.rng() * (this.deck.length + 1));
      return { action: { type: 'insert', pos } };
    }
    if (this.phase === 'alter') {
      const top = this.deck.slice(-3).reverse();
      if (easy) this.shuffle(top);
      // ไม่ให้ประทัดอยู่ใบแรกที่ตัวเองต้องจั่ว
      else top.sort((x, y) => (x.kind === 'bomb') - (y.kind === 'bomb'));
      return { action: { type: 'arrange', order: top.map((c) => c.id) } };
    }
    if (this.phase === 'favor') {
      const keep = (c) => (c.kind === 'defuse' ? 3 : c.kind === 'nope' ? 2 : ANIMALS.includes(c.kind) || c.kind === 'feral' ? 0 : 1);
      if (easy) return { action: { type: 'give', cardId: pick(p.hand).id } };
      return { action: { type: 'give', cardId: [...p.hand].sort((x, y) => keep(x) - keep(y))[0].id } };
    }
    const others = this.alive.filter((x) => x !== p && x.hand.length);
    const risk = (this.alive.length - 1) / Math.max(1, this.deck.length);
    const play = (cards, target) => ({ action: { type: 'play', cards: cards.map((c) => c.id), target: target && target.id } });
    // เสี่ยงมากขึ้น ยิ่งอยากเลี่ยงการจั่ว
    const dodge = of('skip') || of('super') || of('attack') || of('reverse') || of('shuffle') || of('swapdeck') || of('alter') || of('bottom') || (others.length && of('target'));
    const careful = of('defuse') ? risk : risk * 3 + 0.1;
    if (dodge && this.rng() < (easy ? 0.1 : hard ? careful : careful / 2)) return play([dodge], dodge.kind === 'target' ? pick(others) : null);
    if (others.length && this.rng() < (easy ? 0.08 : hard ? 0.35 : 0.2)) {
      const pair = ANIMALS.map((k) => [...p.hand.filter((c) => c.kind === k), ...p.hand.filter((c) => c.kind === 'feral')]).find((l) => l.length >= 2 && l[0].kind !== 'feral');
      if (pair) return play(pair.slice(0, 2), pick(others));
      if (of('favor')) return play([of('favor')], pick(others));
    }
    return { action: { type: 'draw' } };
  }

  // มุมมองเฉพาะคน — ไม่ส่งกองจั่วหรือไพ่คนอื่น
  view(pid) {
    const me = this.players.find((p) => p.id === pid);
    const a = this.pending;
    return {
      phase: this.phase,
      turn: this.phase === 'gameEnd' ? null : this.current.id,
      turnsLeft: this.turnsLeft,
      deckCount: this.deck.length,
      bombs: Math.max(0, this.alive.length - 1),
      discard: this.discard,
      players: this.players.map((p) => ({ id: p.id, name: p.name, alive: p.alive, count: p.hand.length })),
      hand: me ? me.hand : [],
      alive: !!(me && me.alive),
      winner: this.winner,
      extras: this.extras,
      // ไพ่บน 3 ใบ เห็นเฉพาะคนที่กำลังจัดคิว
      peek: this.phase === 'alter' && this.current.id === pid ? this.deck.slice(-3).reverse() : null,
      pending: a && this.phase !== 'defuse' ? {
        type: a.type, from: a.from, target: a.target, want: a.want, nopes: a.nopes || 0, lastBy: a.lastBy,
        msLeft: this.phase === 'window' ? Math.max(0, a.until - this.now()) : 0,
        passed: this.phase === 'window' && a.passed.includes(pid),
      } : null,
    };
  }
}

const meta = { id: 'boom', name: 'ประทัดซ่อน!', tagline: 'จั่วให้รอด อย่าโดนประทัด (แนวแมวระเบิด)', min: 2, max: 4, order: 2, options: [] };
const create = (players, option, { extras = false } = {}) => new Game(players, { extras });

module.exports = { meta, create, Game, NAME, COUNTS, EXTRA_COUNTS };
