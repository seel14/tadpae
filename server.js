'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { Game, RuleError } = require('./game');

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

function broadcast(room) {
  const events = room.game ? room.game.drainEvents() : [];
  for (const m of room.members) {
    if (!m.socket) continue;
    m.socket.emit('state', {
      code: room.code,
      you: m.id,
      host: room.host,
      members: room.members.map((x) => ({ id: x.id, name: x.name, online: !!x.socket })),
      game: room.game ? room.game.view(m.id) : null,
      events,
    });
  }
  scheduleAfk(room);
}

function scheduleAfk(room) {
  const g = room.game;
  const actor = g && !['roundEnd', 'gameEnd'].includes(g.phase) ? g.current.id : null;
  const m = room.members.find((x) => x.id === actor);
  const needed = m && !m.socket && room.members.some((x) => x.socket);
  const key = needed ? actor : null;
  if (room.afkKey === key) return;
  clearTimeout(room.afkTimer);
  room.afkKey = key;
  if (key) {
    room.afkTimer = setTimeout(() => {
      room.afkKey = null;
      if (room.game && room.game.current.id === key) { room.game.autoAct(); broadcast(room); }
    }, AFK_MS);
  }
}

function destroy(room) {
  clearTimeout(room.afkTimer);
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
    if (rooms.size >= 500) throw new RuleError('เซิร์ฟเวอร์เต็ม');
    leaveCurrent();
    const r = { code: newCode(), members: [], game: null, host: null };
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
      if (r.game) throw new RuleError('ห้องนี้เริ่มเกมไปแล้ว');
      if (r.members.length >= 4) throw new RuleError('ห้องเต็มแล้ว (4 คน)');
      if (r.members.some((x) => x.name === name)) throw new RuleError('ชื่อนี้มีคนใช้ในห้องแล้ว');
    }
    if (room !== r) leaveCurrent();
    if (!m) m = addMember(r, token, name);
    m.token = token;
    attach(r, m);
    broadcast(r);
    return { code: r.code };
  });

  on('start', (d) => {
    const r = current();
    if (r.host !== me.id) throw new RuleError('เฉพาะหัวห้อง');
    if (r.game && r.game.phase !== 'gameEnd') throw new RuleError('เกมกำลังเล่นอยู่');
    const ready = r.members.filter((x) => x.socket);
    if (ready.length < 2) throw new RuleError('ต้องมีอย่างน้อย 2 คน');
    r.members = ready;
    const target = [0, 200, 500].includes(d.target) ? d.target : 500;
    r.game = new Game(r.members, { target });
    broadcast(r);
  });

  on('nextRound', () => {
    const r = current();
    if (!r.game || r.game.phase !== 'roundEnd') return;
    r.game.startRound();
    broadcast(r);
  });

  on('action', (d) => {
    const r = current();
    const g = r.game;
    if (!g) throw new RuleError('เกมยังไม่เริ่ม');
    const id = me.id;
    let reveal = null;
    switch (d.type) {
      case 'play': g.play(id, d.cardId, d.color); break;
      case 'draw': g.draw(id); break;
      case 'pass': g.pass(id); break;
      case 'color': g.chooseColor(id, d.color); break;
      case 'accept': g.respondDraw4(id, false); break;
      case 'challenge': reveal = g.respondDraw4(id, true); break;
      case 'uno': g.callUno(id); break;
      case 'catch': g.catchUno(id); break;
      default: throw new RuleError('คำสั่งไม่ถูกต้อง');
    }
    broadcast(r);
    if (reveal) socket.emit('reveal', reveal);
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

server.listen(PORT, () => console.log(`ตัดแปะ! พร้อมเล่นที่ http://localhost:${PORT}`));
