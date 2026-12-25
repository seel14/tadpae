'use strict';
// หมู่บ้านหมาป่า (เกมล่าหมาป่าแบบพื้นบ้าน) — เซิร์ฟเวอร์ทำหน้าที่ผู้ดำเนินเกม
const RuleError = require('./rule-error');

const ROLE = { wolf: 'หมาป่า', villager: 'ชาวบ้าน', seer: 'ผู้หยั่งรู้', guard: 'หมอยา', witch: 'แม่มด', hunter: 'นายพราน' };
const MIN = 5;
const MAX = 12;
const SECONDS = { night: 45, witch: 25, vote: 45, hunter: 25 };
const BOT_LINES = [
  (t) => `ฉันว่า ${t} ดูแปลก ๆ นะ`, (t) => `เมื่อคืนได้ยินเสียงแถวบ้าน ${t}`, (t) => `${t} เงียบผิดปกติ`,
  () => 'ฉันเป็นชาวบ้านธรรมดา สาบาน!', () => 'ใครมีเบาะแสบ้าง', (t) => `ขอจับตา ${t} ไว้ก่อน`,
];

class Game {
  constructor(players, { day = 120, extras = true, rng = Math.random, now = Date.now } = {}) {
    if (players.length < MIN || players.length > MAX) throw new RuleError(`ต้องมีผู้เล่น ${MIN}–${MAX} คน`);
    this.rng = rng;
    this.now = now;
    this.daySeconds = day;
    this.extras = extras;
    const n = players.length;
    const wolves = n <= 6 ? 1 : n <= 10 ? 2 : 3;
    const roles = Array(wolves).fill('wolf').concat('seer', 'guard');
    if (extras) roles.push(...['witch', 'hunter'].slice(0, n >= 7 ? 2 : 1));
    while (roles.length < n) roles.push('villager');
    this.shuffle(roles);
    this.players = players.map((p, i) => ({ id: p.id, name: p.name, bot: !!p.bot, role: roles[i], alive: true }));
    this.events = [];
    this.chat = [];
    this.seq = 0;
    this.seen = {};       // ผลส่องของผู้หยั่งรู้: id -> เป็นหมาป่าไหม
    this.claims = {};     // หมาป่าที่ผู้หยั่งรู้ประกาศ
    this.suspicion = {};  // คนที่เคยถูกโหวต ใช้ให้บอตตัดสินใจ
    this.potions = { heal: true, poison: true };
    this.lastGuard = null;
    this.night = 0;
    this.winner = null;
    this.log('round', 'แจกบทบาทแล้ว', {});
    this.startNight();
  }

  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  pickOne(a) { return a[Math.floor(this.rng() * a.length)]; }
  log(type, text, extra = {}) { this.events.push({ type, text, ...extra }); }
  drainEvents() { return this.events.splice(0); }
  drainPrivates() { return []; }
  player(id) { return this.players.find((p) => p.id === id); }
  get alive() { return this.players.filter((p) => p.alive); }
  aliveRole(role) { return this.alive.find((p) => p.role === role); }
  get wolves() { return this.alive.filter((p) => p.role === 'wolf'); }

  say(channel, text, from = null) {
    this.chat.push({ n: ++this.seq, channel, text, from });
    if (this.chat.length > 200) this.chat.shift();
  }
  announce(text, extra) { this.say('sys', text); if (extra) this.log('news', text, extra); }
  setPhase(phase, seconds) {
    this.phase = phase;
    // เซิร์ฟเวอร์ตั้งเวลาใหม่เมื่อค่าเปลี่ยน จึงห้ามซ้ำกับค่าเดิม
    const at = this.now() + seconds * 1000;
    this.until = at === this.until ? at + 1 : at;
  }

  startNight() {
    this.night++;
    this.acted = { wolf: {}, seer: null, guard: null };
    this.setPhase('night', SECONDS.night);
    this.announce(`🌙 คืนที่ ${this.night} หมู่บ้านหลับตา`, { fx: 'night' });
  }

  nightDone() {
    return this.wolves.every((w) => this.acted.wolf[w.id])
      && (!this.aliveRole('seer') || this.acted.seer)
      && (!this.aliveRole('guard') || this.acted.guard);
  }
  endNight() {
    const tally = this.count(this.acted.wolf);
    this.victim = tally.length ? this.pickOne(tally.filter((t) => t.n === tally[0].n)).id : null;
    this.lastGuard = this.acted.guard;
    const witch = this.aliveRole('witch');
    if (witch && (this.potions.heal || this.potions.poison)) return this.setPhase('witch', SECONDS.witch);
    this.dawn(false, null);
  }
  dawn(heal, poison) {
    const dead = [];
    if (this.victim && this.victim !== this.lastGuard && !heal) dead.push(this.victim);
    if (poison && !dead.includes(poison)) dead.push(poison);
    this.day = this.night;
    if (!dead.length) this.announce('☀️ เช้าแล้ว เมื่อคืนไม่มีใครตาย', { fx: 'safe' });
    else this.announce(`☀️ เช้าแล้ว`, { fx: 'dawn' });
    this.kill(dead, 'ถูกพบเป็นศพ', () => this.startDay());
  }

  // ฆ่าผู้เล่น ถ้านายพรานตาย ให้ยิงก่อนไปช่วงถัดไป
  kill(ids, how, next) {
    let shooter = null;
    for (const id of ids) {
      const p = this.player(id);
      if (!p || !p.alive) continue;
      p.alive = false;
      this.announce(`💀 ${p.name} ${how} (${ROLE[p.role]})`, { fx: 'death', who: p.id });
      if (p.role === 'hunter' && this.extras) shooter = p;
    }
    if (shooter && this.alive.length) {
      this.shooter = shooter.id;
      this.after = next;
      return this.setPhase('hunter', SECONDS.hunter);
    }
    if (!this.checkWin()) next();
  }

  startDay() {
    this.ready = new Set();
    this.spoke = new Set();
    this.setPhase('day', this.daySeconds);
  }
  startVote() {
    this.votes = {};
    this.setPhase('vote', SECONDS.vote);
    this.announce('🗳️ ถึงเวลาโหวต');
  }
  count(votes) {
    const map = {};
    for (const t of Object.values(votes)) if (t !== 'skip') map[t] = (map[t] || 0) + 1;
    return Object.entries(map).map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
  }
  endVote() {
    const tally = this.count(this.votes);
    const skips = Object.values(this.votes).filter((v) => v === 'skip').length;
    for (const t of tally) this.suspicion[t.id] = (this.suspicion[t.id] || 0) + t.n;
    const top = tally[0];
    if (!top || top.n <= skips || (tally[1] && tally[1].n === top.n)) {
      this.announce('⚖️ เสียงไม่ชี้ขาด ไม่มีใครถูกขับไล่', { fx: 'safe' });
      return this.startNight();
    }
    this.kill([top.id], `ถูกหมู่บ้านขับไล่ ${top.n} เสียง`, () => this.startNight());
  }

  checkWin() {
    const wolves = this.wolves.length;
    const others = this.alive.length - wolves;
    if (wolves && wolves < others) return false;
    this.winner = wolves ? 'wolf' : 'village';
    this.phase = 'end';
    this.until = null;
    this.announce(wolves ? '🐺 หมาป่าครองหมู่บ้าน!' : '🏡 หมู่บ้านปลอดภัย! หมาป่าถูกกำจัดหมด', { fx: wolves ? 'wolfwin' : 'win' });
    return true;
  }

  need(pid) {
    const p = this.player(pid);
    if (!p) throw new RuleError('คุณไม่ได้อยู่ในเกม');
    if (!p.alive) throw new RuleError('คุณตายแล้ว');
    return p;
  }
  target(id, { not } = {}) {
    const t = this.player(id);
    if (!t || !t.alive) throw new RuleError('เลือกคนที่ยังมีชีวิต');
    if (not && not(t)) throw new RuleError('เลือกคนนี้ไม่ได้');
    return t;
  }

  nightAct(pid, id) {
    const p = this.need(pid);
    if (this.phase !== 'night') throw new RuleError('ยังไม่ใช่กลางคืน');
    if (p.role === 'wolf') {
      this.acted.wolf[p.id] = this.target(id, { not: (t) => t.role === 'wolf' }).id;
    } else if (p.role === 'seer') {
      if (this.acted.seer) throw new RuleError('คืนนี้ส่องไปแล้ว');
      const t = this.target(id, { not: (x) => x === p });
      this.acted.seer = t.id;
      this.seen[t.id] = t.role === 'wolf';
    } else if (p.role === 'guard') {
      this.acted.guard = this.target(id, { not: (t) => t.id === this.lastGuard }).id;
    } else throw new RuleError('คืนนี้คุณนอนหลับ');
    if (this.nightDone()) this.endNight();
  }

  witchAct(pid, heal, poison) {
    const p = this.need(pid);
    if (this.phase !== 'witch' || p.role !== 'witch') throw new RuleError('ตอนนี้ใช้ยาไม่ได้');
    if (heal && (!this.potions.heal || !this.victim)) throw new RuleError('ไม่มียาช่วยชีวิตแล้ว');
    if (poison) {
      if (!this.potions.poison) throw new RuleError('ไม่มียาพิษแล้ว');
      this.target(poison, { not: (t) => t === p });
    }
    if (heal) this.potions.heal = false;
    if (poison) this.potions.poison = false;
    this.dawn(!!heal, poison || null);
  }

  shoot(pid, id) {
    if (this.phase !== 'hunter' || pid !== this.shooter) throw new RuleError('ตอนนี้ยิงไม่ได้');
    const t = id ? this.target(id) : null;
    const next = this.after;
    this.shooter = null;
    if (t) this.announce(`🏹 นายพรานยิง ${t.name}!`, { fx: 'shot', who: t.id });
    this.kill(t ? [t.id] : [], 'ถูกยิง', next);
  }

  vote(pid, id) {
    const p = this.need(pid);
    if (this.phase !== 'vote') throw new RuleError('ยังไม่ถึงเวลาโหวต');
    if (id !== 'skip') this.target(id, { not: (t) => t === p });
    this.votes[pid] = id;
    if (this.alive.every((x) => this.votes[x.id])) this.endVote();
  }

  dayDone() {
    // คนจริงที่ยังรอดกดพร้อมครบ และบอตพูดครบแล้ว
    return this.alive.every((p) => (p.bot ? this.spoke.has(p.id) : this.ready.has(p.id)));
  }
  setReady(pid) {
    this.need(pid);
    if (this.phase !== 'day') throw new RuleError('ยังไม่ใช่กลางวัน');
    this.ready.add(pid);
    if (this.dayDone()) this.startVote();
  }

  message(pid, raw) {
    const p = this.player(pid);
    const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!p || !text) throw new RuleError('พิมพ์ข้อความก่อน');
    let channel = 'day';
    if (this.phase !== 'end') {
      if (!p.alive) channel = 'dead';
      else if (this.phase === 'night' && p.role === 'wolf') channel = 'wolf';
      else if (this.phase === 'night' || this.phase === 'witch') throw new RuleError('กลางคืนห้ามส่งเสียง');
    }
    const t = this.now();
    if (!p.bot && p.lastMsg && t - p.lastMsg < 700) throw new RuleError('ส่งช้าลงหน่อย');
    p.lastMsg = t;
    this.say(channel, text, p.name);
  }

  act(pid, d) {
    if (d.type === 'chat') return this.message(pid, d.text);
    if (this.phase === 'end') throw new RuleError('เกมจบแล้ว');
    switch (d.type) {
      case 'night': return this.nightAct(pid, d.target);
      case 'witch': return this.witchAct(pid, d.heal, d.poison);
      case 'shoot': return this.shoot(pid, d.target);
      case 'ready': return this.setReady(pid);
      case 'vote': return this.vote(pid, d.target);
      case 'botTalk': {
        const p = this.need(pid);
        if (this.phase !== 'day' || !p.bot) throw new RuleError('คำสั่งไม่ถูกต้อง');
        this.spoke.add(pid);
        if (d.claim && p.role === 'seer') { this.claims[d.claim] = true; }
        if (d.text) this.message(pid, d.text);
        if (this.dayDone()) this.startVote();
        return;
      }
      default: throw new RuleError('คำสั่งไม่ถูกต้อง');
    }
  }

  deadline() { return this.until; }
  timeout() {
    if (this.phase === 'night') this.endNight();
    else if (this.phase === 'witch') this.dawn(false, null);
    else if (this.phase === 'day') this.startVote();
    else if (this.phase === 'vote') this.endVote();
    else if (this.phase === 'hunter') this.shoot(this.shooter, null);
  }
  isOver() { return this.phase === 'end'; }
  waitingOn() { return null; } // ทุกช่วงมีเวลาจำกัดอยู่แล้ว
  autoAct() {}

  removePlayer(pid) {
    const p = this.player(pid);
    if (!p) return;
    const wasAlive = p.alive;
    p.alive = false;
    p.gone = true;
    this.say('sys', `${p.name} ออกจากเกม`);
    if (this.phase === 'end') return;
    if (this.phase === 'hunter' && this.shooter === pid) return this.shoot(pid, null);
    if (!wasAlive || this.checkWin()) return;
    if (this.phase === 'night') { delete this.acted.wolf[pid]; if (this.nightDone()) this.endNight(); }
    else if (this.phase === 'witch' && p.role === 'witch') this.dawn(false, null);
    else if (this.phase === 'day' && this.dayDone()) this.startVote();
    else if (this.phase === 'vote') { delete this.votes[pid]; if (this.alive.every((x) => this.votes[x.id])) this.endVote(); }
  }

  botMove(pid, level = 'hard') {
    const me = this.player(pid);
    if (!me || this.phase === 'end') return null;
    const easy = level === 'easy';
    const hard = level === 'hard';
    const move = (action, delay = 1) => ({ action, delay });
    if (this.phase === 'hunter') {
      return pid === this.shooter ? move({ type: 'shoot', target: this.suspect(me, level) }, 2) : null;
    }
    if (!me.alive) return null;
    const others = this.alive.filter((p) => p !== me);

    if (this.phase === 'night') {
      if (me.role === 'wolf') {
        if (this.acted.wolf[pid]) return null;
        const prey = others.filter((p) => p.role !== 'wolf');
        // ตามเพื่อนหมาป่าที่เลือกแล้ว ถ้าระดับโหดเล็งผู้หยั่งรู้ที่เปิดตัว
        const mate = Object.values(this.acted.wolf).find((id) => prey.some((p) => p.id === id));
        const claimer = hard && this.claimer && prey.find((p) => p.id === this.claimer);
        return move({ type: 'night', target: mate || (claimer ? claimer.id : this.pickOne(prey).id) }, 3);
      }
      if (me.role === 'seer' && !this.acted.seer) {
        const fresh = others.filter((p) => easy || !(p.id in this.seen));
        return move({ type: 'night', target: this.pickOne(fresh.length ? fresh : others).id }, 2);
      }
      if (me.role === 'guard' && !this.acted.guard) {
        const options = this.alive.filter((p) => p.id !== this.lastGuard);
        const claimer = hard && options.find((p) => p.id === this.claimer);
        return move({ type: 'night', target: (claimer || this.pickOne(options)).id }, 2);
      }
      return null;
    }
    if (this.phase === 'witch') {
      if (me.role !== 'witch') return null;
      const heal = this.potions.heal && !!this.victim && (this.victim === pid || this.rng() < (easy ? 0.3 : this.night === 1 ? 0.9 : 0.6));
      let poison = null;
      if (this.potions.poison && this.night > 1 && this.rng() < (easy ? 0.1 : 0.4)) poison = this.suspect(me, level);
      return move({ type: 'witch', heal, poison }, 3);
    }
    if (this.phase === 'day') {
      if (this.spoke.has(pid)) return null;
      // ผู้หยั่งรู้ระดับโหดบอกผลเมื่อเจอหมาป่า
      const found = hard && me.role === 'seer' && others.find((p) => this.seen[p.id] && !this.claims[p.id]);
      if (found) {
        this.claimer = pid;
        return move({ type: 'botTalk', claim: found.id, text: `ฉันเป็นผู้หยั่งรู้! ${found.name} คือหมาป่า` }, 3);
      }
      const talk = this.rng() < 0.6 && others.length;
      return move({ type: 'botTalk', text: talk ? this.pickOne(BOT_LINES)(this.pickOne(others).name) : '' }, talk ? 2 : 1);
    }
    if (this.phase === 'vote') {
      if (this.votes[pid]) return null;
      // รอคนจริงโหวตก่อน จะได้ตามกระแสได้
      return move({ type: 'vote', target: this.suspect(me, level) || 'skip' }, 1.5);
    }
    return null;
  }

  // บอตเลือกเป้า: ใช้เฉพาะข้อมูลที่บทบาทตัวเองรู้
  suspect(me, level) {
    let pool = this.alive.filter((p) => p !== me);
    if (!pool.length) return null;
    if (me.role === 'wolf') pool = pool.filter((p) => p.role !== 'wolf');
    if (level === 'easy') return this.pickOne(pool.length ? pool : this.alive).id;
    if (me.role === 'seer') {
      const known = pool.find((p) => this.seen[p.id]);
      if (known) return known.id;
      const unknown = pool.filter((p) => !(p.id in this.seen));
      if (unknown.length) pool = unknown;
    } else if (me.role !== 'wolf' && level === 'hard') {
      const claimed = pool.find((p) => this.claims[p.id]);
      if (claimed) return claimed.id;
    }
    // ตามเสียงส่วนใหญ่ที่กำลังโหวต ไม่งั้นดูคนที่เคยโดนสงสัย
    const leader = this.phase === 'vote' && this.count(this.votes).find((t) => pool.some((p) => p.id === t.id));
    if (leader && this.rng() < 0.65) return leader.id;
    const max = Math.max(...pool.map((p) => this.suspicion[p.id] || 0));
    if (max && this.rng() < 0.5) return this.pickOne(pool.filter((p) => (this.suspicion[p.id] || 0) === max)).id;
    return this.pickOne(pool).id;
  }

  view(pid) {
    const me = this.player(pid);
    const over = this.phase === 'end';
    const dead = !me || !me.alive;
    const wolf = me && me.role === 'wolf';
    const canSee = (c) => c.channel === 'day' || c.channel === 'sys' || over
      || (c.channel === 'wolf' && (wolf || dead)) || (c.channel === 'dead' && dead);
    return {
      phase: this.phase,
      night: this.night,
      msLeft: this.until ? Math.max(0, this.until - this.now()) : 0,
      winner: this.winner,
      me: me && { id: me.id, role: me.role, alive: me.alive },
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        alive: p.alive,
        role: over || !p.alive || p === me || (wolf && p.role === 'wolf') ? p.role : null,
      })),
      seen: me && me.role === 'seer' ? this.seen : null,
      wolfVotes: wolf && this.phase === 'night' ? this.acted.wolf : null,
      nightPick: me && this.phase === 'night' && (me.role === 'seer' || me.role === 'guard') ? this.acted[me.role] : null,
      lastGuard: me && me.role === 'guard' ? this.lastGuard : null,
      victim: me && me.role === 'witch' && this.phase === 'witch' && this.potions.heal ? this.victim : null,
      potions: me && me.role === 'witch' ? this.potions : null,
      shooting: this.phase === 'hunter' && this.shooter === pid,
      ready: this.phase === 'day' ? [...this.ready] : [],
      votes: this.phase === 'vote' ? this.votes : null,
      chat: this.chat.filter(canSee).slice(-40),
    };
  }
}

const meta = {
  id: 'wolf', name: 'หมู่บ้านหมาป่า', tagline: 'หาหมาป่าก่อนหมู่บ้านจะหมด (แนว Werewolf)', min: MIN, max: MAX, order: 4,
  extrasLabel: 'บทบาทเสริม: แม่มด (7 คนขึ้นไปมีนายพรานด้วย)',
  options: [{ value: 120, label: 'คุยกลางวัน 2 นาที' }, { value: 60, label: 'คุยกลางวัน 1 นาที' }, { value: 300, label: 'คุยกลางวัน 5 นาที' }],
};
const create = (players, option, { extras = false } = {}) => new Game(players, { day: [60, 120, 300].includes(option) ? option : 120, extras });

module.exports = { meta, create, Game, ROLE };
