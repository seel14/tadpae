'use strict';
// ระบบกติกาล้วน ๆ (ไม่รู้จักเน็ตเวิร์ก) — เซิร์ฟเวอร์เป็นผู้ตัดสินคนเดียว

const COLORS = ['r', 'y', 'g', 'b'];
const COLOR_NAME = { r: 'แดง', y: 'เหลือง', g: 'เขียว', b: 'น้ำเงิน' };
const VALUE_NAME = { skip: 'ข้าม', rev: 'ย้อนทิศ', d2: '+2', wild: 'เปลี่ยนสี', wd4: 'เปลี่ยนสี +4', da: 'ทิ้งยกสี', se: 'ข้ามทุกคน', swap: 'สลับมือ', shuf: 'เขย่ารวม', wd6: 'เปลี่ยนสี +6' };
const SPECIALS = ['da', 'se', 'swap', 'shuf', 'wd6'];

function buildDeck(extras = false) {
  const deck = [];
  let id = 0;
  const add = (c, v) => deck.push({ id: 'c' + (id++), c, v });
  for (const c of COLORS) {
    add(c, '0');
    for (let n = 0; n < 2; n++) {
      for (let v = 1; v <= 9; v++) add(c, String(v));
      add(c, 'skip');
      add(c, 'rev');
      add(c, 'd2');
    }
  }
  for (let n = 0; n < 4; n++) { add('w', 'wild'); add('w', 'wd4'); }
  if (extras) {
    for (const c of COLORS) { add(c, 'da'); add(c, 'se'); }
    for (let n = 0; n < 2; n++) { add('w', 'swap'); add('w', 'shuf'); add('w', 'wd6'); }
  }
  return deck; // 108 ใบ + การ์ดพิเศษ 14 ใบ
}

const cardPoints = (card) => (card.c === 'w' ? 50 : /^\d$/.test(card.v) ? Number(card.v) : 20);
const cardName = (card) => (card.c === 'w' ? VALUE_NAME[card.v] : `${COLOR_NAME[card.c]} ${VALUE_NAME[card.v] || card.v}`);

const RuleError = require('./rule-error');

class Game {
  constructor(players, { target = 500, rng = Math.random, extras = false } = {}) {
    this.extras = extras;
    if (players.length < 2 || players.length > 4) throw new RuleError('ต้องมีผู้เล่น 2–4 คน');
    this.rng = rng;
    this.target = target; // 0 = เล่นรอบเดียว
    this.players = players.map((p) => ({ id: p.id, name: p.name, hand: [], score: 0 }));
    this.dealer = Math.floor(rng() * this.players.length);
    this.round = 0;
    this.events = [];
    this.startRound();
  }

  // ---------- ตัวช่วย ----------
  log(type, text, extra = {}) { this.events.push({ type, text, ...extra }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  get top() { return this.discard[this.discard.length - 1]; }
  get current() { return this.players[this.turn]; }
  player(pid) {
    const p = this.players.find((x) => x.id === pid);
    if (!p) throw new RuleError('ไม่พบผู้เล่น');
    return p;
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  nextIndex(from = this.turn, steps = 1) {
    const n = this.players.length;
    return (((from + this.dir * steps) % n) + n) % n;
  }
  give(p, count) {
    const got = [];
    for (let i = 0; i < count; i++) {
      if (!this.deck.length) {
        if (this.discard.length <= 1) break;
        const top = this.discard.pop();
        this.deck = this.shuffle(this.discard);
        this.discard = [top];
        this.log('shuffle', 'กองจั่วหมด — สับกองทิ้งกลับมาใช้ใหม่');
      }
      const card = this.deck.pop();
      p.hand.push(card);
      got.push(card);
    }
    if (p.hand.length > 1) {
      p.saidUno = false;
      if (this.unoTarget === p.id) this.unoTarget = null;
    }
    return got;
  }
  matches(card) { return card.c === 'w' || card.c === this.color || card.v === this.top.v; }
  playableIds(pid) {
    if (this.current.id !== pid) return [];
    if (this.phase === 'play') return this.current.hand.filter((c) => this.matches(c)).map((c) => c.id);
    if (this.phase === 'drawn') return [this.drawnId];
    return [];
  }
  // ผู้เล่นคนอื่นเริ่มตาแล้ว = หมดสิทธิ์จับคนลืมประกาศ
  beginAction(pid) {
    if (this.unoTarget && this.unoTarget !== pid) this.unoTarget = null;
  }
  requireTurn(pid, ...phases) {
    if (this.phase === 'roundEnd' || this.phase === 'gameEnd') throw new RuleError('รอบนี้จบแล้ว');
    if (this.current.id !== pid) throw new RuleError('ยังไม่ถึงตาคุณ');
    if (!phases.includes(this.phase)) throw new RuleError('ทำแบบนั้นตอนนี้ไม่ได้');
  }
  advance(steps = 1) {
    this.turn = this.nextIndex(this.turn, steps);
    this.phase = 'play';
    this.drawnId = null;
  }

  // ---------- เริ่มรอบ ----------
  startRound() {
    if (this.phase === 'gameEnd') throw new RuleError('เกมจบแล้ว');
    if (this.round > 0) this.dealer = (this.dealer + 1) % this.players.length;
    this.round++;
    this.deck = this.shuffle(buildDeck(this.extras));
    this.discard = [];
    this.dir = 1;
    this.unoTarget = null;
    this.pending = null;
    this.drawnId = null;
    this.result = null;
    for (const p of this.players) { p.hand = []; p.saidUno = false; this.give(p, 7); }

    let first = this.deck.pop();
    while (first.v === 'wd4' || SPECIALS.includes(first.v)) { // ใบเปิดเป็น +4 หรือการ์ดพิเศษ ต้องสอดกลับแล้วเปิดใหม่
      this.deck.splice(Math.floor(this.rng() * this.deck.length), 0, first);
      first = this.deck.pop();
    }
    this.discard.push(first);
    this.color = first.c === 'w' ? null : first.c;
    this.turn = this.nextIndex(this.dealer);
    this.phase = 'play';
    this.log('round', `เริ่มรอบที่ ${this.round} · ใบเปิดคือ ${cardName(first)}`);
    this.applyOpening(first);
  }

  applyOpening(first) {
    if (first.v === 'wild') {
      this.phase = 'chooseColor';
    } else if (first.v === 'skip') {
      this.log('skip', `${this.current.name} ถูกข้าม`);
      this.advance();
    } else if (first.v === 'd2') {
      this.give(this.current, 2);
      this.log('draw', `${this.current.name} จั่ว 2 ใบ และถูกข้าม`);
      this.advance();
    } else if (first.v === 'rev') {
      this.dir = -1;
      this.turn = this.dealer; // เจ้ามือเริ่มก่อน แล้ววนย้อนทาง
      this.log('rev', 'ย้อนทิศ — เจ้ามือเริ่มก่อน');
    }
  }

  // ---------- การกระทำ ----------
  chooseColor(pid, color) {
    this.requireTurn(pid, 'chooseColor');
    if (!COLORS.includes(color)) throw new RuleError('สีไม่ถูกต้อง');
    this.beginAction(pid);
    this.color = color;
    this.phase = 'play';
    this.log('color', `${this.current.name} เลือกสี${COLOR_NAME[color]}`);
  }

  play(pid, cardId, color, target) {
    this.requireTurn(pid, 'play', 'drawn');
    const p = this.current;
    const i = p.hand.findIndex((c) => c.id === cardId);
    if (i < 0) throw new RuleError('คุณไม่มีไพ่ใบนี้');
    const card = p.hand[i];
    if (this.phase === 'drawn' && card.id !== this.drawnId) throw new RuleError('ลงได้เฉพาะใบที่เพิ่งจั่ว');
    if (!this.matches(card)) throw new RuleError('สีหรือสัญลักษณ์ไม่ตรงกับใบบนกอง');
    if (card.c === 'w' && !COLORS.includes(color)) throw new RuleError('เลือกสีก่อน');

    let friend = null;
    if (card.v === 'swap' && p.hand.length > 1) {
      friend = this.players.find((x) => x.id === target && x !== p);
      if (!friend) throw new RuleError('เลือกคนที่จะสลับมือ');
    }

    this.beginAction(pid);
    const prevColor = this.color;
    // +4 ผิดกติกาถ้ายังถือ "สี" ที่ตรงกับสีปัจจุบันอยู่
    const bluff = card.v === 'wd4' && p.hand.some((c) => c.id !== card.id && c.c === prevColor);
    p.hand.splice(i, 1);
    this.discard.push(card);
    this.color = card.c === 'w' ? color : card.c;
    this.log('play', `${p.name} ลง ${cardName(card)}${card.c === 'w' ? ` → สี${COLOR_NAME[color]}` : ''}`, { by: p.id });

    const two = this.players.length === 2;
    const next = this.players[this.nextIndex()];
    if (card.v === 'da') this.discardColor(p, card.c);
    const declared = p.saidUno;
    p.saidUno = false;
    if (p.hand.length === 1) {
      if (declared) this.log('uno', `${p.name}: "เหลือใบเดียว!"`, { by: p.id, fx: 'uno', who: p.id });
      else this.unoTarget = p.id;
    }
    // หมดมือแล้วชนะทันที ผลของการ์ดสลับ/เขย่าไม่ต้องทำ
    if (p.hand.length && card.v === 'swap') this.swapHands(p, friend);
    if (p.hand.length && card.v === 'shuf') this.shuffleHands();

    if (card.v === 'wd4') {
      this.pending = { from: p.id, prevColor, bluff };
      this.advance();
      this.phase = 'challenge';
      this.log('wd4', `${this.current.name} โดน +4!`, { fx: 'wild4', who: this.current.id });
      return;
    }
    if (card.v === 'skip') {
      this.log('skip', `${next.name} ถูกข้าม`, { fx: 'skip', who: next.id });
      this.advance(2);
    } else if (card.v === 'se') {
      this.log('skip', `ข้ามทุกคน! ${p.name} เล่นต่อ`, { fx: 'skipall', who: p.id });
      this.advance(0);
    } else if (card.v === 'rev') {
      this.dir *= -1;
      if (two) { this.log('skip', `${next.name} ถูกข้าม`, { fx: 'skip', who: next.id }); this.advance(2); } // 2 คน: ย้อน = ข้าม
      else { this.log('rev', 'ย้อนทิศ!', { fx: 'reverse' }); this.advance(); }
    } else if (card.v === 'd2' || card.v === 'wd6') {
      const n = card.v === 'd2' ? 2 : 6;
      this.give(next, n);
      this.log('draw', `${next.name} จั่ว ${n} ใบ และถูกข้าม`, { fx: 'plus', n, who: next.id });
      this.advance(2);
    } else {
      this.advance();
    }
    if (!p.hand.length) this.endRound(p);
  }

  discardColor(p, color) {
    const gone = p.hand.filter((c) => c.c === color);
    p.hand = p.hand.filter((c) => c.c !== color);
    this.discard.splice(this.discard.length - 1, 0, ...gone); // สอดใต้ใบบนสุด
    this.log('discard', `${p.name} ทิ้งสี${COLOR_NAME[color]}อีก ${gone.length} ใบ`, { fx: 'dump', n: gone.length, who: p.id });
  }
  // หลังไพ่เปลี่ยนมือ ใครเหลือใบเดียวต้องประกาศใหม่
  resetUno() {
    for (const x of this.players) x.saidUno = false;
    const lone = this.players.find((x) => x.hand.length === 1);
    this.unoTarget = lone ? lone.id : null;
  }
  swapHands(p, friend) {
    [p.hand, friend.hand] = [friend.hand, p.hand];
    this.resetUno();
    this.log('swap', `${p.name} สลับมือกับ ${friend.name}!`, { fx: 'swap', who: friend.id, by: p.id });
  }
  shuffleHands() {
    const all = this.shuffle(this.players.flatMap((x) => x.hand));
    for (const x of this.players) x.hand = [];
    for (let i = 0; i < all.length; i++) this.players[this.nextIndex(this.turn, i + 1)].hand.push(all[i]);
    this.resetUno();
    this.log('shuffle', 'เขย่ารวมไพ่ทุกคน แล้วแจกใหม่!', { fx: 'shuffle' });
  }

  draw(pid) {
    this.requireTurn(pid, 'play');
    this.beginAction(pid);
    const p = this.current;
    const [card] = this.give(p, 1);
    this.log('draw', `${p.name} จั่ว 1 ใบ`);
    if (card && this.matches(card)) {
      this.phase = 'drawn'; // ลงใบที่จั่วได้ทันที หรือเก็บไว้
      this.drawnId = card.id;
    } else {
      this.advance();
    }
  }

  pass(pid) {
    this.requireTurn(pid, 'drawn');
    this.beginAction(pid);
    this.advance();
  }

  // ผู้ที่โดน +4 เลือก: ยอมรับ หรือ ท้าจับโกง
  respondDraw4(pid, challenge) {
    this.requireTurn(pid, 'challenge');
    this.beginAction(pid);
    const victim = this.current;
    const { from, prevColor, bluff } = this.pending;
    const offender = this.player(from);
    this.pending = null;
    let reveal = null;
    if (!challenge) {
      this.give(victim, 4);
      this.log('draw', `${victim.name} จั่ว 4 ใบ และถูกข้าม`, { fx: 'plus', n: 4, who: victim.id });
      this.advance();
    } else {
      reveal = { to: victim.id, name: offender.name, color: prevColor, hand: offender.hand.map((c) => ({ ...c })) };
      if (bluff) {
        this.give(offender, 4);
        this.log('challenge', `ท้าสำเร็จ! ${offender.name} โกง +4 ต้องจั่ว 4 ใบเอง`, { fx: 'plus', n: 4, who: offender.id });
        this.phase = 'play'; // ผู้ท้าเล่นตาตัวเองต่อ
      } else {
        this.give(victim, 6);
        this.log('challenge', `ท้าพลาด! ${victim.name} จั่ว 6 ใบ และถูกข้าม`, { fx: 'plus', n: 6, who: victim.id });
        this.advance();
      }
    }
    if (!offender.hand.length) this.endRound(offender);
    return reveal;
  }

  callUno(pid) {
    const p = this.player(pid);
    if (this.unoTarget === pid) {
      this.unoTarget = null;
    } else if (this.current.id === pid && p.hand.length === 2 && this.playableIds(pid).length && !p.saidUno) {
      p.saidUno = true;
      return; // จะประกาศออกเสียงเมื่อลงใบแล้ว
    } else {
      throw new RuleError('ตอนนี้ยังประกาศไม่ได้');
    }
    this.log('uno', `${p.name}: "เหลือใบเดียว!"`, { by: pid, fx: 'uno', who: pid });
  }

  catchUno(pid) {
    const catcher = this.player(pid);
    if (!this.unoTarget || this.unoTarget === pid) throw new RuleError('ไม่มีใครให้จับ');
    const target = this.player(this.unoTarget);
    this.unoTarget = null;
    this.give(target, 2);
    this.log('catch', `${catcher.name} จับได้! ${target.name} ลืมประกาศ จั่ว 2 ใบ`, { fx: 'catch', n: 2, who: target.id });
  }

  // ---------- จบรอบ / ออกจากเกม ----------
  endRound(winner) {
    const points = this.players.reduce((s, p) => s + p.hand.reduce((t, c) => t + cardPoints(c), 0), 0);
    winner.score += points;
    this.unoTarget = null;
    this.pending = null;
    const over = !this.target || winner.score >= this.target;
    this.phase = over ? 'gameEnd' : 'roundEnd';
    this.result = {
      winner: winner.id,
      name: winner.name,
      points,
      hands: this.players.map((p) => ({ id: p.id, name: p.name, score: p.score, hand: p.hand })),
    };
    this.log('win', `${winner.name} ${over ? 'ชนะเกม' : 'ชนะรอบนี้'}! +${points} แต้ม`, { fx: 'win', who: winner.id });
  }

  removePlayer(pid) {
    const i = this.players.findIndex((p) => p.id === pid);
    if (i < 0) return;
    const [gone] = this.players.splice(i, 1);
    this.deck.unshift(...gone.hand);
    this.log('leave', `${gone.name} ออกจากเกม`);
    if (this.phase === 'gameEnd') return;
    if (this.players.length < 2) {
      const w = this.players[0];
      this.phase = 'gameEnd';
      this.turn = 0;
      this.pending = null;
      this.unoTarget = null;
      if (w) this.result = { winner: w.id, name: w.name, points: 0, hands: [{ id: w.id, name: w.name, score: w.score, hand: w.hand }] };
      return;
    }
    if (this.unoTarget === pid) this.unoTarget = null;
    if (i <= this.dealer) this.dealer = (this.dealer - 1 + this.players.length) % this.players.length;
    const wasTurn = i === this.turn;
    if (i < this.turn) this.turn--;
    if (wasTurn) {
      // ส่งตาให้คนถัดไปตามทิศ
      this.turn = this.dir === 1 ? i % this.players.length : (i - 1 + this.players.length) % this.players.length;
      if (this.phase === 'chooseColor') this.color = COLORS[Math.floor(this.rng() * 4)];
      if (this.phase !== 'roundEnd') { this.phase = 'play'; this.drawnId = null; this.pending = null; }
    } else if (this.pending && this.pending.from === pid) {
      this.pending = null; // คนลง +4 ออกไปแล้ว ยกเลิกบทลงโทษ
      this.phase = 'play';
    }
  }

  // เล่นแทนเมื่อผู้เล่นหลุด
  autoAct() {
    const pid = this.current.id;
    if (this.phase === 'chooseColor') this.chooseColor(pid, COLORS[Math.floor(this.rng() * 4)]);
    else if (this.phase === 'challenge') this.respondDraw4(pid, false);
    else if (this.phase === 'drawn') this.pass(pid);
    else if (this.phase === 'play') { this.draw(pid); if (this.phase === 'drawn') this.pass(pid); }
  }

  // มุมมองเฉพาะคน — ไม่ส่งไพ่ของคนอื่นออกจากเซิร์ฟเวอร์
  view(pid) {
    const me = this.players.find((p) => p.id === pid);
    const over = this.phase === 'roundEnd' || this.phase === 'gameEnd';
    const playing = !over && !!this.current;
    return {
      round: this.round,
      target: this.target,
      phase: this.phase,
      dir: this.dir,
      color: this.color,
      top: this.top,
      deckCount: this.deck.length,
      turn: playing ? this.current.id : null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, count: p.hand.length, score: p.score })),
      hand: me ? me.hand : [],
      playable: me && playing ? this.playableIds(pid) : [],
      drawnId: playing && this.current.id === pid ? this.drawnId : null,
      pendingFrom: this.pending ? this.pending.from : null,
      unoTarget: this.unoTarget,
      saidUno: !!(me && me.saidUno),
      result: over ? this.result : null,
    };
  }
}

// ---------- ส่วนเชื่อมกับระบบห้อง ----------
const meta = {
  id: 'uno', name: 'ตัดแปะ!', tagline: 'ทิ้งไพ่ให้หมดมือ (แนว UNO)', min: 2, max: 4, order: 1,
  options: [
    { value: 500, label: 'สะสมถึง 500 แต้ม (กติกาทางการ)' },
    { value: 200, label: 'สะสมถึง 200 แต้ม' },
    { value: 0, label: 'รอบเดียวจบ' },
  ],
};
const create = (players, option, { extras = false } = {}) => new Game(players, { target: [0, 200, 500].includes(option) ? option : 500, extras });

Object.assign(Game.prototype, {
  act(pid, d) {
    switch (d.type) {
      case 'play': this.play(pid, d.cardId, d.color, d.target); break;
      case 'draw': this.draw(pid); break;
      case 'pass': this.pass(pid); break;
      case 'color': this.chooseColor(pid, d.color); break;
      case 'accept': this.respondDraw4(pid, false); break;
      case 'challenge': this.privates = [this.respondDraw4(pid, true)]; break;
      case 'uno': this.callUno(pid); break;
      case 'catch': this.catchUno(pid); break;
      case 'nextRound': this.player(pid); if (this.phase === 'roundEnd') this.startRound(); break;
      default: throw new RuleError('คำสั่งไม่ถูกต้อง');
    }
  },
  drainPrivates() { const p = this.privates || []; this.privates = []; return p; },
  isOver() { return this.phase === 'gameEnd'; },
  waitingOn() { return this.phase === 'roundEnd' || this.phase === 'gameEnd' ? null : this.current.id; },
  deadline() { return null; },
  // บอตตัดสินใจจากข้อมูลที่ตัวเองเห็นเท่านั้น คืน null ถ้าไม่มีอะไรต้องทำ
  botMove(pid, level = 'hard') {
    if (this.phase === 'roundEnd' || this.phase === 'gameEnd') return null;
    const me = this.player(pid);
    const easy = level === 'easy';
    const hard = level === 'hard';
    const chance = (easyP, normalP, hardP) => this.rng() < (easy ? easyP : hard ? hardP : normalP);
    const any = (list) => list[Math.floor(this.rng() * list.length)];
    // บอตง่าย/กลางมีสิทธิ์ลืมประกาศ
    if (this.unoTarget === pid) {
      if (chance(0, 0.5, 1)) return { action: { type: 'uno' } };
      if (this.current.id !== pid) return null; // ยังเป็นตาตัวเอง (เช่น หลังลงข้าม) ต้องเล่นต่อ
    }
    // หน่วงก่อนจับ ให้คนมีเวลากดประกาศ
    const caught = this.unoTarget && this.unoTarget !== pid && chance(0, 0.4, 1) ? { action: { type: 'catch' }, delay: 3 } : null;
    if (this.current.id !== pid) return caught;
    const bestColor = () => {
      if (easy) return any(COLORS);
      const n = (c) => me.hand.filter((x) => x.c === c).length;
      return [...COLORS].sort((a, b) => n(b) - n(a))[0];
    };
    const play = (card) => {
      const others = this.players.filter((x) => x !== me);
      const target = card.v !== 'swap' ? undefined : easy ? any(others).id : [...others].sort((a, b) => a.hand.length - b.hand.length)[0].id;
      return { action: { type: 'play', cardId: card.id, color: card.c === 'w' ? bestColor() : undefined, target } };
    };
    if (this.phase === 'chooseColor') return { action: { type: 'color', color: bestColor() } };
    if (this.phase === 'challenge') return { action: { type: chance(0, 0.1, 0.2) ? 'challenge' : 'accept' } };
    const ids = this.playableIds(pid);
    const cards = me.hand.filter((c) => ids.includes(c.id));
    if (cards.length && me.hand.length === 2 && !me.saidUno && chance(0.4, 0.75, 1)) return { action: { type: 'uno' } };
    // เก็บไพ่ดำไว้ใช้ทีหลัง
    // บอตง่ายบางทีมองไม่เห็นว่ามีใบลงได้ และเลือกใบแบบสุ่ม
    if (easy && this.phase === 'play' && this.rng() < 0.25) return { action: { type: 'draw' } };
    if (cards.length) return play(hard ? cards.find((c) => c.c !== 'w') || cards[0] : any(cards));
    return { action: { type: this.phase === 'drawn' ? 'pass' : 'draw' } };
  },
  timeout() {},
});

module.exports = { meta, create, Game, RuleError, buildDeck, cardPoints, COLORS, SPECIALS };
