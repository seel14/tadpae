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
      members: room.members.map((x) => ({ id: x.id, name: x.name, online: !!x.socket })),
      game: g ? g.view(m.id) : null,
      events,
    });
    for (const p of privates) if (p.to === m.id) m.socket.emit('private', p);
  }
  scheduleAfk(room);
  scheduleDeadline(room);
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
  const needed = m && !m.socket && room.members.some((x) => x.socket);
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
  rooms.delete(room.code);
}

function dropMember(room, member) {
  room.members = room.members.filter((x) => x !== member);
  if (room.game) room.game.removePlayer(member.id);
  if (!room.members.length) return destroy(room);
  if (room.host === member.id) room.host = (room.members.find((x) => x.socket) || room.members[0]).id;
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
    const r = { code: newCode(), type, members: [], game: null, host: null };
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
    let m = r.members.find((x) => x.token === token) || r.members.find((x) => !x.socket && x.name === name);
    if (!m) {
      const { max } = games[r.type].meta;
      if (r.game) throw new RuleError('ห้องนี้เริ่มเกมไปแล้ว');
      if (r.members.length >= max) throw new RuleError(`ห้องเต็มแล้ว (${max} คน)`);
      if (r.members.some((x) => x.name === name)) throw new RuleError('ชื่อนี้มีคนใช้ในห้องแล้ว');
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
    if (r.members.length > meta.max) throw new RuleError(`เกมนี้เล่นได้ไม่เกิน ${meta.max} คน`);
    r.type = meta.id;
    r.game = null;
    broadcast(r);
  });

  on('start', (d) => {
    const r = asHost();
    const mod = games[r.type];
    const ready = r.members.filter((x) => x.socket);
    if (ready.length < mod.meta.min) throw new RuleError(`ต้องมีอย่างน้อย ${mod.meta.min} คน`);
    r.members = ready;
    r.game = mod.create(r.members, d.option);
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
