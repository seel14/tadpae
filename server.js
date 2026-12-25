'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const RuleError = require('./games/rule-error');
const { games, list } = require('./games');

const PORT = process.env.PORT || 3000;
const AFK_MS = Number(process.env.AFK_MS) || 30000;       // หลุดนานเท่านี้ ระบบเล่นแทน
const EMPTY_ROOM_MS = 10 * 60 * 1000;
const BOT_MS = Number(process.env.BOT_MS) || 1300;        // บอตคิดนานเท่านี้
const LEVELS = ['easy', 'normal', 'hard'];
const BOT_LEVELS = [...LEVELS, 'random']; // random = สุ่มให้แต่ละตัวตอนเริ่มเกม
const BOT_NAMES = ['🤖 กาว', '🤖 คลิป', '🤖 กระดุม', '🤖 เชือก', '🤖 หมุด', '🤖 ดินสอ', '🤖 ยางลบ', '🤖 ลวด', '🤖 จุก', '🤖 ตะปู', '🤖 ฟาง'];

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 4096 });
const rooms = new Map();

const newCode = () => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); }
  while (rooms.has(code));
  return code;
};
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 14);
const gameOf = (id) => {
  if (!Object.hasOwn(games, id)) throw new RuleError('ไม่พบเกมนี้');
  return games[id];
};

function broadcast(room) {
  const g = room.game;
  const events = g ? g.drainEvents() : [];
  const privates = g ? g.drainPrivates() : [];
  for (const m of room.members) {
    if (!m.socket) continue;
    m.socket.emit('state', {
      code: room.code,
      type: room.type,
      you: m.id,
      host: room.host,
      botLevel: room.botLevel,
      extras: room.extras,
      members: room.members.map((x) => ({ id: x.id, name: x.name, bot: !!x.bot, online: !!(x.bot || x.socket) })),
      game: g ? g.view(m.id) : null,
      events,
    });
    for (const p of privates) if (p.to === m.id) m.socket.emit('private', p);
  }
  scheduleAfk(room);
  scheduleDeadline(room);
  scheduleBots(room);
}

// ทำทีละตัว ทีละการกระทำ และเล่นเฉพาะตอนมีคนจริงออนไลน์
function nextBotMove(room) {
  if (!room.game || !room.members.some((x) => x.socket)) return null;
  const moves = room.members.filter((x) => x.bot)
    .map((x) => ({ id: x.id, ...room.game.botMove(x.id, x.level || room.botLevel) }))
    .filter((x) => x.action);
  return moves.sort((a, b) => (a.delay || 1) - (b.delay || 1))[0] || null;
}

function scheduleBots(room) {
  const move = nextBotMove(room);
  const delay = move ? (move.delay || 1) : null;
  // มีคิวที่เร็วเท่ากันหรือเร็วกว่าอยู่แล้ว ไม่ต้องเริ่มจับเวลาใหม่
  if (room.botTimer && delay !== null && room.botDelay <= delay) return;
  clearTimeout(room.botTimer);
  room.botTimer = null;
  if (!move) return;
  room.botDelay = delay;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    const now = nextBotMove(room);
    if (!now) return;
    try {
      room.game.act(now.id, now.action);
    } catch (e) {
      console.error('bot', e.message);
      if (room.game.waitingOn() !== now.id) return;
      room.game.autoAct();
    }
    broadcast(room);
  }, BOT_MS * delay * (room.members.length > 4 ? 0.7 : 1)); // โต๊ะใหญ่ บอตคิดไวขึ้น
}

// ช่วงรอที่มีเวลาจำกัด (เช่น รอคนค้านคำสั่ง)
function scheduleDeadline(room) {
  const at = room.game ? room.game.deadline() : null;
  if (room.deadlineAt === at) return;
  clearTimeout(room.deadlineTimer);
  room.deadlineAt = at;
  if (at) {
    room.deadlineTimer = setTimeout(() => {
      room.deadlineAt = null;
      if (!room.game) return;
      room.game.timeout();
      broadcast(room);
    }, Math.max(0, at - Date.now()) + 20);
  }
}

function scheduleAfk(room) {
  const actor = room.game ? room.game.waitingOn() : null;
  const m = room.members.find((x) => x.id === actor);
  const needed = m && !m.bot && !m.socket && room.members.some((x) => x.socket);
  const key = needed ? actor : null;
  if (room.afkKey === key) return;
  clearTimeout(room.afkTimer);
  room.afkKey = key;
  if (key) {
    room.afkTimer = setTimeout(() => {
      room.afkKey = null;
      if (room.game && room.game.waitingOn() === key) { room.game.autoAct(); broadcast(room); }
    }, AFK_MS);
  }
}

function destroy(room) {
  clearTimeout(room.afkTimer);
  clearTimeout(room.deadlineTimer);
  clearTimeout(room.emptyTimer);
  clearTimeout(room.botTimer);
  rooms.delete(room.code);
}

function dropMember(room, member) {
  room.members = room.members.filter((x) => x !== member);
  if (room.game) room.game.removePlayer(member.id);
  const humans = room.members.filter((x) => !x.bot);
  if (!humans.length) return destroy(room);
  if (room.host === member.id) room.host = (humans.find((x) => x.socket) || humans[0]).id;
  broadcast(room);
}

io.on('connection', (socket) => {
  let room = null;
  let me = null;
  socket.emit('games', list);

  const on = (name, fn) => socket.on(name, (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      reply({ ok: true, ...(fn(data && typeof data === 'object' ? data : {}) || {}) });
    } catch (e) {
      if (!(e instanceof RuleError)) console.error(e);
      reply({ ok: false, error: e instanceof RuleError ? e.message : 'เกิดข้อผิดพลาด' });
    }
  });

  const attach = (r, m) => {
    if (m.socket && m.socket !== socket) m.socket.emit('kicked');
    room = r; me = m; m.socket = socket;
    clearTimeout(r.emptyTimer);
  };
  const current = () => {
    if (!room || !rooms.has(room.code) || !room.members.includes(me) || me.socket !== socket) throw new RuleError('คุณไม่ได้อยู่ในห้องแล้ว');
    return room;
  };
  const asHost = () => {
    const r = current();
    if (r.host !== me.id) throw new RuleError('เฉพาะหัวห้อง');
    if (r.game && !r.game.isOver()) throw new RuleError('เกมกำลังเล่นอยู่');
    return r;
  };
  const leaveCurrent = () => {
    if (room && me && me.socket === socket && room.members.includes(me)) dropMember(room, me);
    room = me = null;
  };
  const addMember = (r, token, name) => {
    const m = { id: 'p' + Math.random().toString(36).slice(2, 9), token, name, socket: null };
    r.members.push(m);
    return m;
  };
  const checkIdentity = (d) => {
    const name = cleanName(d.name);
    const token = String(d.token || '');
    if (!name) throw new RuleError('ใส่ชื่อก่อน');
    if (token.length < 8 || token.length > 64) throw new RuleError('รีเฟรชหน้าแล้วลองใหม่');
    return { name, token };
  };

  on('create', (d) => {
    const { name, token } = checkIdentity(d);
    const type = gameOf(d.game).meta.id;
    if (rooms.size >= 500) throw new RuleError('เซิร์ฟเวอร์เต็ม');
    leaveCurrent();
    const r = { code: newCode(), type, members: [], game: null, host: null, botLevel: 'easy', extras: true };
    rooms.set(r.code, r);
    const m = addMember(r, token, name);
    r.host = m.id;
    attach(r, m);
    broadcast(r);
    return { code: r.code };
  });

  on('join', (d) => {
    const { name, token } = checkIdentity(d);
    const r = rooms.get(String(d.code || '').toUpperCase());
    if (!r) throw new RuleError('ไม่พบห้องนี้');
    // กลับเข้าที่เดิม: token ตรง หรือ ชื่อตรงกับคนที่หลุดอยู่
    let m = r.members.find((x) => x.token === token) || r.members.find((x) => !x.bot && !x.socket && x.name === name);
    if (!m) {
      const { max } = games[r.type].meta;
      if (r.game) throw new RuleError('ห้องนี้เริ่มเกมไปแล้ว');
      if (r.members.some((x) => x.name === name)) throw new RuleError('ชื่อนี้มีคนใช้ในห้องแล้ว');
      if (r.members.length >= max) {
        // คนจริงมาก่อนบอต: ถ้าเต็มเพราะมีบอต เอาบอตตัวท้ายออก
        const bot = r.members.findLast((x) => x.bot);
        if (!bot) throw new RuleError(`ห้องเต็มแล้ว (${max} คน)`);
        r.members = r.members.filter((x) => x !== bot);
      }
    }
    if (room !== r) leaveCurrent();
    if (!m) m = addMember(r, token, name);
    m.token = token;
    attach(r, m);
    broadcast(r);
    return { code: r.code };
  });

  on('setGame', (d) => {
    const r = asHost();
    const { meta } = gameOf(d.game);
    const humans = r.members.filter((x) => !x.bot);
    if (humans.length > meta.max) throw new RuleError(`เกมนี้เล่นได้ไม่เกิน ${meta.max} คน`);
    // เปลี่ยนไปเกมที่โต๊ะเล็กกว่า: ตัดบอตส่วนเกินออก
    r.members = [...humans, ...r.members.filter((x) => x.bot).slice(0, meta.max - humans.length)];
    r.type = meta.id;
    r.game = null;
    broadcast(r);
  });

  on('setBots', (d) => {
    const r = asHost();
    const humans = r.members.filter((x) => !x.bot);
    const room4 = games[r.type].meta.max - humans.length;
    if (!Number.isInteger(d.count) || d.count < 0 || d.count > room4) throw new RuleError(`เพิ่มบอตได้ไม่เกิน ${room4} ตัว`);
    r.game = null; // กลับไปห้องรอ
    const bots = r.members.filter((x) => x.bot).slice(0, d.count);
    while (bots.length < d.count) {
      const name = BOT_NAMES.find((n) => !r.members.concat(bots).some((x) => x.name === n)) || `🤖 บอต ${bots.length + 1}`;
      bots.push({ id: 'b' + Math.random().toString(36).slice(2, 9), token: null, name, socket: null, bot: true });
    }
    r.members = [...humans, ...bots];
    broadcast(r);
  });

  on('setBotLevel', (d) => {
    const r = asHost();
    if (!BOT_LEVELS.includes(d.level)) throw new RuleError('ไม่มีระดับนี้');
    r.botLevel = d.level;
    broadcast(r);
  });

  on('setExtras', (d) => {
    const r = asHost();
    r.extras = !!d.on;
    broadcast(r);
  });

  on('start', (d) => {
    const r = asHost();
    const mod = games[r.type];
    const ready = r.members.filter((x) => x.socket || x.bot);
    if (ready.length < mod.meta.min) throw new RuleError(`ต้องมีอย่างน้อย ${mod.meta.min} คน`);
    r.members = ready;
    for (const x of r.members) if (x.bot) x.level = r.botLevel === 'random' ? LEVELS[Math.floor(Math.random() * LEVELS.length)] : null;
    r.game = mod.create(r.members, d.option, { extras: r.extras });
    broadcast(r);
  });

  on('action', (d) => {
    const r = current();
    if (!r.game) throw new RuleError('เกมยังไม่เริ่ม');
    r.game.act(me.id, d);
    broadcast(r);
  });

  on('leave', () => leaveCurrent());

  socket.on('disconnect', () => {
    if (!room || !me || me.socket !== socket) return;
    me.socket = null;
    const r = room;
    const m = me;
    if (!r.game) {
      // ในล็อบบี้ให้เวลากลับมา 15 วินาที
      setTimeout(() => { if (rooms.has(r.code) && !m.socket && !r.game && r.members.includes(m)) dropMember(r, m); }, 15000);
    }
    if (r.game && r.host === m.id) r.host = (r.members.find((x) => x.socket) || m).id;
    if (!r.members.some((x) => x.socket)) r.emptyTimer = setTimeout(() => destroy(r), EMPTY_ROOM_MS);
    broadcast(r);
  });
});

server.listen(PORT, () => console.log(`โต๊ะกระดาษ พร้อมเล่นที่ http://localhost:${PORT}`));
