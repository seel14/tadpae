'use strict';
// โครงกลาง: หน้าแรก ห้องรอ หน้าต่างย่อย — หน้าจอแต่ละเกมลงทะเบียนไว้ใน GAMES
const GAMES = {};
const $ = (id) => document.getElementById(id);
const socket = io();
const store = {
  get(s, k) { try { return window[s].getItem(k); } catch { return null; } },
  set(s, k, v) { try { window[s].setItem(k, v); } catch { /* โหมดส่วนตัว */ } },
};
const token = store.get('sessionStorage', 'tp-token') || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
store.set('sessionStorage', 'tp-token', token);
let myRoom = store.get('sessionStorage', 'tp-room');
let state = null;
let gameList = [];
let picked = store.get('localStorage', 'tp-game') || 'uno';
let mounted = null; // เกมที่วาดอยู่บนโต๊ะ
let logLines = [];

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

// ---------- สื่อสาร ----------
let toastTimer;
function toast(msg, shout) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'show' + (shout ? ' shout' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, shout ? 1800 : 2400);
}
function send(event, data, done) {
  socket.emit(event, data, (res) => {
    if (!res.ok) toast(res.error);
    if (done) done(res);
  });
}
const act = (type, extra = {}) => send('action', { type, ...extra });

function enter(event) {
  const name = $('name').value.trim();
  if (!name) { toast('ใส่ชื่อก่อน'); $('name').focus(); return; }
  store.set('localStorage', 'tp-name', name);
  send(event, { name, token, code: $('code').value.trim(), game: picked }, (res) => {
    if (res.ok) { myRoom = res.code; store.set('sessionStorage', 'tp-room', res.code); history.replaceState(null, '', `?room=${res.code}`); }
  });
}
function goHome() {
  myRoom = null; state = null; logLines = []; mounted = null;
  Music.track('calm');
  store.set('sessionStorage', 'tp-room', '');
  history.replaceState(null, '', location.pathname);
  closeModal();
  show('home');
}
const show = (id) => ['home', 'lobby', 'table'].forEach((s) => { $(s).hidden = s !== id; });

socket.on('connect', () => {
  if (!myRoom) return;
  send('join', { code: myRoom, name: store.get('localStorage', 'tp-name'), token }, (res) => { if (!res.ok) goHome(); });
});
socket.on('disconnect', () => toast('การเชื่อมต่อหลุด กำลังต่อใหม่…'));
socket.on('kicked', () => { goHome(); toast('เปิดเกมนี้จากหน้าต่างอื่นแล้ว'); });
socket.on('games', (list) => { gameList = list; renderPicker(); if (state) render(); });
socket.on('state', (s) => {
  state = s;
  for (const e of s.events) {
    if (e.type === 'round') { logLines = []; mounted = null; }
    logLines.push(e.text);
  }
  logLines = logLines.slice(-2);
  render();
  FX.play(s.events, s.you);
});
socket.on('private', (p) => { if (mounted && GAMES[mounted].private) GAMES[mounted].private(p); });

// ---------- หน้าต่างย่อย ----------
let modalKind = null;
function openModal(...nodes) { $('modalBody').replaceChildren(...nodes); $('modal').hidden = false; }
function closeModal() { $('modal').hidden = true; modalKind = null; }
const isReading = () => modalKind === 'rules';

function showRules() {
  const id = state ? state.type : picked;
  const ul = el('ul', 'rules');
  GAMES[id].rules.forEach((t) => ul.append(el('li', '', t)));
  const b = el('button', 'btn b', 'เข้าใจแล้ว');
  b.onclick = () => { closeModal(); rerender(); };
  openModal(el('h3', '', `กติกา ${(gameList.find((g) => g.id === id) || {}).name || ''}`), ul, b);
  modalKind = 'rules';
}

// ปุ่มท้ายเกม: หัวห้องเริ่มใหม่ หรือกลับไปเลือกเกม
function endButtons(option) {
  if (state.host !== state.you) return [el('p', 'hint', 'รอหัวห้องเริ่มเกมใหม่')];
  const again = el('button', 'btn r', 'เล่นเกมใหม่');
  again.onclick = () => { mounted = null; send('start', { option }); };
  const change = el('button', 'btn b', 'เปลี่ยนเกม / ปรับบอต');
  change.onclick = () => send('setGame', { game: state.type });
  return [again, change];
}

// ---------- วาดหน้าจอ ----------
function gameTiles(current, onPick) {
  return gameList.map((g) => {
    const b = el('button', `tile${g.id === current ? ' on' : ''}`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(g.id === current));
    b.append(el('strong', '', g.name), el('small', '', g.tagline));
    b.onclick = () => onPick(g.id);
    return b;
  });
}
function renderPicker() {
  if (!gameList.some((g) => g.id === picked)) picked = gameList[0].id;
  $('homeGames').replaceChildren(...gameTiles(picked, (id) => { picked = id; store.set('localStorage', 'tp-game', id); renderPicker(); }));
}

function rerender() { if (state) render(); }
function render() {
  if (!state) return;
  Music.track(state.game ? state.type : 'calm');
  if (!state.game) { mounted = null; if (!isReading()) closeModal(); renderLobby(); return; }
  show('table');
  if (mounted !== state.type) {
    mounted = state.type;
    if (!isReading()) closeModal();
    $('stage').className = '';
    GAMES[mounted].mount($('stage'));
  }
  GAMES[mounted].render(state);
}

function renderLobby() {
  show('lobby');
  $('roomCode').textContent = state.code;
  $('invite').value = `${location.origin}${location.pathname}?room=${state.code}`;
  $('memberList').replaceChildren(...state.members.map((m) =>
    el('li', '', `${m.name}${m.id === state.host ? ' 👑' : ''}${m.id === state.you ? ' (คุณ)' : ''}${m.online ? '' : ' — หลุด'}`)));
  const isHost = state.host === state.you;
  $('hostBox').hidden = !isHost;
  $('waitHost').hidden = isHost;
  const meta = gameList.find((g) => g.id === state.type);
  if (!meta) return;
  $('lobbyGame').textContent = `${meta.name} · ${meta.min}–${meta.max} คน`;
  $('lobbyGames').replaceChildren(...(isHost ? gameTiles(state.type, (id) => send('setGame', { game: id })) : []));
  const select = $('option');
  if (select.dataset.game !== meta.id) {
    select.dataset.game = meta.id;
    select.replaceChildren(...meta.options.map((o) => { const n = el('option', '', o.label); n.value = o.value; return n; }));
  }
  $('optionBox').hidden = !meta.options.length;
  const bots = state.members.filter((m) => m.bot).length;
  $('extras').checked = state.extras;
  $('extrasText').textContent = meta.extrasLabel || 'ใส่การ์ดพิเศษ';
  $('botCount').textContent = bots;
  $('levelBox').hidden = !bots;
  $('botLevel').value = state.botLevel;
  $('botMinus').disabled = !bots;
  $('botPlus').disabled = $('botMax').disabled = state.members.length >= meta.max;
  $('start').disabled = state.members.length < meta.min;
  $('start').textContent = state.members.length < meta.min ? `ต้องมีอย่างน้อย ${meta.min} คน (เพิ่มบอตได้)` : `เริ่มเกม (${state.members.length} คน)`;
}

// ---------- ปุ่ม ----------
$('create').onclick = () => enter('create');
$('join').onclick = () => enter('join');
$('code').onkeydown = (e) => { if (e.key === 'Enter') enter('join'); };
$('start').onclick = () => { mounted = null; send('start', { option: Number($('option').value) }); };
const addBots = (n) => send('setBots', { count: state.members.filter((m) => m.bot).length + n });
$('botMinus').onclick = () => addBots(-1);
$('botPlus').onclick = () => addBots(1);
$('botMax').onclick = () => addBots(gameList.find((g) => g.id === state.type).max - state.members.length);
$('botLevel').onchange = () => send('setBotLevel', { level: $('botLevel').value });
Music.init();
$('extras').onchange = () => send('setExtras', { on: $('extras').checked });
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('invite').value); toast('คัดลอกแล้ว'); }
  catch { $('invite').select(); toast('กดคัดลอกจากช่องด้านล่าง'); }
};
document.querySelectorAll('.rulesBtn').forEach((b) => { b.onclick = showRules; });
document.querySelectorAll('.leaveBtn').forEach((b) => {
  let armed = 0;
  b.onclick = () => {
    if (state && state.game && Date.now() - armed > 3000) { armed = Date.now(); toast('กดอีกครั้งเพื่อออกจากเกม'); return; }
    send('leave', {}, goHome);
  };
});

$('name').value = store.get('localStorage', 'tp-name') || '';
const invited = new URLSearchParams(location.search).get('room');
if (invited) $('code').value = invited.slice(0, 5).toUpperCase();
if (invited && myRoom !== invited.toUpperCase()) myRoom = null;
