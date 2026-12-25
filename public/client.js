'use strict';
const $ = (id) => document.getElementById(id);
const socket = io();
const COL = { r: '#e4604e', y: '#f2b632', g: '#5aa469', b: '#4a86c5' };
const DARK = { r: '#b23f31', y: '#c98a0c', g: '#3b7a49', b: '#2f6299' };
const CNAME = { r: 'แดง', y: 'เหลือง', g: 'เขียว', b: 'น้ำเงิน' };

const store = {
  get(s, k) { try { return window[s].getItem(k); } catch { return null; } },
  set(s, k, v) { try { window[s].setItem(k, v); } catch { /* โหมดส่วนตัว */ } },
};
const token = store.get('sessionStorage', 'tp-token') || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
store.set('sessionStorage', 'tp-token', token);
let myRoom = store.get('sessionStorage', 'tp-room');
let state = null;
let lastTop = null;
let logLines = [];

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

// ---------- วาดไพ่ (SVG กระดาษตัด) ----------
// แต่ละสีมีรูปทรงของตัวเอง แยกได้แม้ตาบอดสี
const SHAPE = {
  r: 'M50 36c8-18 34-8 28 9 18 1 21 28 4 34 11 15-7 35-22 24-3 19-31 17-32-1-17 10-35-12-22-25-18-9-9-36 10-32-3-20 25-28 34-9z', // ดอกไม้
  y: 'M50 25l10 17 19-7-2 20 20 6-14 14 13 16-20 4 1 21-18-10-9 18-11-17-18 9 1-20-20-4 13-15-14-15 20-5-2-21 20 8z',         // ดวงอาทิตย์
  g: 'M50 24C86 34 96 80 68 106c-6 6-12 9-18 10-6-1-12-4-18-10C4 80 14 34 50 24z',                                              // ใบไม้
  b: 'M5 110L36 42l13 20 14-32 32 80z',                                                                                        // ภูเขา
};
const ICON = {
  skip: (s) => `<circle cx="50" cy="75" r="20" fill="none" stroke="${s}" stroke-width="8"/><path d="M36 89L64 61" stroke="${s}" stroke-width="8" stroke-linecap="round"/>`,
  rev: (s) => `<path d="M30 68h30v-11l18 16-18 15V77H30zM70 90H45v11L27 86l18-16v11h25z" fill="${s}" transform="translate(-2 -4)"/>`,
};

function face(card) {
  const txt = (x, y, size, s, fill) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="Mali,sans-serif" font-weight="700" fill="${fill}">${s}</text>`;
  if (!card) { // หลังไพ่: กระดาษห่อสีม่วงกับนกพับ
    return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="#7b5ea7"/>
      <path d="M14 24h72M14 126h72" stroke="#fbf4e4" stroke-width="3" stroke-dasharray="6 6"/>
      <path d="M18 70l30 12 8-34 8 34 22-18-14 32-22 8-22-10z" fill="#fbf4e4"/><path d="M48 82l8-34 8 34-14 22z" fill="#d9cce9"/></svg>`;
  }
  const wild = card.c === 'w';
  const bg = wild ? '#4a3f45' : COL[card.c];
  const dark = wild ? '#2b2328' : DARK[card.c];
  const label = card.v === 'd2' ? '+2' : card.v === 'wd4' ? '+4' : card.v === 'wild' ? '★' : /^\d$/.test(card.v) ? card.v : '';
  const corner = label || (card.v === 'skip' ? '⊘' : '⇄');
  let mid;
  if (wild) {
    mid = `<g stroke="#fbf4e4" stroke-width="3"><path d="M50 75L18 62 40 30z" fill="${COL.r}"/><path d="M50 75L40 30l40 14z" fill="${COL.y}"/>
      <path d="M50 75l30-31 6 46z" fill="${COL.b}"/><path d="M50 75l36 15-28 30z" fill="${COL.g}"/><path d="M50 75l8 45-40-18z" fill="${COL.r}"/><path d="M50 75l-32 27V62z" fill="${COL.y}"/></g>
      <circle cx="50" cy="75" r="22" fill="#fbf4e4"/>${txt(50, 86, card.v === 'wd4' ? 28 : 32, label, '#4a3f45')}`;
  } else {
    mid = `<path d="${SHAPE[card.c]}" fill="rgba(0,0,0,.28)" transform="translate(3 6)"/><path d="${SHAPE[card.c]}" fill="#fbf4e4"/>` +
      (ICON[card.v] ? `<g transform="translate(0 ${card.c === 'b' ? 8 : 0})">${ICON[card.v](dark)}</g>` : txt(50, card.c === 'b' ? 102 : 90, card.v === 'd2' ? 36 : 46, label, dark));
  }
  return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="${bg}"/>
    <path d="M6 118l20 6 18-5 22 9 28-6v15q0 7-7 7H13q-7 0-7-7z" fill="${dark}" opacity=".55"/>
    <g transform="translate(50 75) scale(.84) translate(-50 -75)">${mid}</g>${txt(19, 28, 19, corner, '#fff')}<g transform="rotate(180 81 128)">${txt(81, 134, 19, corner, '#fff')}</g></svg>`;
}
const describe = (c) => {
  const v = { skip: 'ข้าม', rev: 'ย้อนทิศ', d2: '+2', wild: 'เปลี่ยนสี', wd4: 'เปลี่ยนสี +4' }[c.v] || c.v;
  return c.c === 'w' ? v : `${CNAME[c.c]} ${v}`;
};
function cardEl(card, tag = 'div') {
  const n = el(tag, 'card');
  n.innerHTML = face(card); // card มาจากเซิร์ฟเวอร์ ค่าจำกัดตามสำรับ
  if (card) { n.title = describe(card); n.setAttribute('aria-label', describe(card)); }
  return n;
}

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
  send(event, { name, token, code: $('code').value.trim() }, (res) => {
    if (res.ok) { myRoom = res.code; store.set('sessionStorage', 'tp-room', res.code); history.replaceState(null, '', `?room=${res.code}`); }
  });
}
function goHome() {
  myRoom = null; state = null; logLines = []; lastTop = null;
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
socket.on('state', (s) => {
  state = s;
  for (const e of s.events) {
    logLines.push(e.text);
    if (e.type === 'uno' || e.type === 'catch') toast(e.text, true);
    if (e.type === 'round') { logLines = [e.text]; lastTop = null; }
  }
  logLines = logLines.slice(-2);
  render();
});
socket.on('reveal', (r) => {
  // แสดงหลังการ render ของ state
  const box = el('div', 'mini');
  r.hand.forEach((c) => box.append(cardEl(c)));
  const b = el('button', 'btn b', 'ปิด');
  b.onclick = () => { peeking = false; closeModal(); render(); };
  peeking = true;
  openModal(el('h3', '', `ไพ่ของ ${r.name} (สีก่อนลง +4 คือ${CNAME[r.color]})`), box, b);
});

// ---------- หน้าต่างย่อย ----------
let peeking = false;
let modalKind = null;
function openModal(...nodes) { $('modalBody').replaceChildren(...nodes); $('modal').hidden = false; }
function closeModal() { $('modal').hidden = true; modalKind = null; }

function colorPicker(onPick, cancel) {
  const grid = el('div', 'colors');
  for (const c of 'rygb') {
    const b = el('button', 'btn ' + c, CNAME[c]);
    b.onclick = () => { closeModal(); onPick(c); };
    grid.append(b);
  }
  const nodes = [el('h3', '', 'เลือกสี'), grid];
  if (cancel) { const x = el('button', 'link', 'ยกเลิก'); x.onclick = closeModal; nodes.push(x); }
  // ให้เห็นไพ่ในมือตอนเลือกสี
  const mini = el('div', 'mini');
  state.game.hand.forEach((c) => mini.append(cardEl(c)));
  openModal(...nodes, mini);
}

function showRules() {
  const ul = el('ul', 'rules');
  [
    'แจกคนละ 7 ใบ ผลัดกันลงไพ่ที่สี ตัวเลข หรือสัญลักษณ์ตรงกับใบบนกอง',
    'ไม่ลงก็ได้ ให้จั่ว 1 ใบ ถ้าใบนั้นลงได้จะลงทันทีหรือเก็บไว้ก็ได้',
    'ข้าม = คนถัดไปเสียตา · ย้อนทิศ = กลับทาง (เล่น 2 คนเท่ากับข้าม)',
    '+2 = คนถัดไปจั่ว 2 ใบและเสียตา · ★ = เลือกสีใหม่ · ไม่มีการซ้อน +2/+4',
    '+4 ลงได้อย่างถูกกติกาเมื่อไม่มีสีที่ตรงกับกอง แต่แอบโกงได้ คนโดนมีสิทธิ์ท้า: โกงจริงคนลงจั่ว 4 ท้าพลาดคนท้าจั่ว 6',
    'เหลือ 2 ใบให้กด “เหลือใบเดียว!” ก่อนหรือทันทีหลังลง ถ้าถูกจับก่อนคนถัดไปเล่น จั่ว 2',
    'หมดมือก่อนชนะรอบ ได้แต้มจากไพ่คนอื่น: เลข = ตามหน้าไพ่, ข้าม/ย้อน/+2 = 20, ★/+4 = 50',
  ].forEach((t) => ul.append(el('li', '', t)));
  const b = el('button', 'btn b', 'เข้าใจแล้ว');
  b.onclick = () => { closeModal(); if (state) render(); };
  modalKind = 'rules';
  openModal(el('h3', '', 'กติกา'), ul, b);
}

// ---------- วาดหน้าจอ ----------
function render() {
  if (!state) return;
  if (!state.game) { peeking = false; if (modalKind !== 'rules') closeModal(); renderLobby(); return; }
  renderTable();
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
  $('start').disabled = state.members.length < 2;
  $('start').textContent = state.members.length < 2 ? 'รอเพื่อนเข้าห้อง…' : `เริ่มเกม (${state.members.length} คน)`;
}

function renderTable() {
  show('table');
  const g = state.game;
  const myTurn = g.turn === state.you;
  const nameOf = (id) => (g.players.find((p) => p.id === id) || {}).name || '';
  const online = (id) => (state.members.find((m) => m.id === id) || {}).online;
  $('info').textContent = `ห้อง ${state.code} · รอบ ${g.round} · ${g.dir === 1 ? '↻ ตามเข็ม' : '↺ ทวนเข็ม'}`;

  // เรียงคู่แข่งตามลำดับที่นั่งต่อจากเรา
  const at = g.players.findIndex((p) => p.id === state.you);
  const others = [...g.players.slice(at + 1), ...g.players.slice(0, at)];
  $('opps').replaceChildren(...others.map((p) => {
    const box = el('div', `opp${p.id === g.turn ? ' turn' : ''}${online(p.id) ? '' : ' off'}`);
    const fan = el('div', 'fan');
    for (let i = 0; i < Math.min(p.count, 10); i++) fan.append(el('i'));
    box.append(el('div', 'who', p.name + (online(p.id) ? '' : ' (หลุด)')), fan, el('div', '', `${p.count} ใบ · ${p.score} แต้ม`));
    return box;
  }));

  const canDraw = myTurn && g.phase === 'play';
  $('deck').className = 'pile' + (canDraw && !g.playable.length ? ' can' : '');
  $('deck').disabled = !canDraw;
  $('deck').replaceChildren(cardEl(null));

  const top = cardEl(g.top);
  if (g.top.id !== lastTop) { top.classList.add('drop'); lastTop = g.top.id; }
  $('discard').replaceChildren(top);
  const sw = el('b');
  sw.style.background = g.color ? COL[g.color] : '#4a3f45';
  $('swatch').replaceChildren(sw, el('span', '', g.color ? CNAME[g.color] : '?'));

  $('log').replaceChildren(...logLines.map((t) => el('div', '', t)));

  const me = g.players[at];
  let status = `ตาของ ${nameOf(g.turn)}`;
  if (myTurn) status = g.phase === 'drawn' ? 'ใบที่จั่วลงได้! ลง หรือ เก็บไว้' : g.playable.length ? 'ตาคุณแล้ว!' : 'ไม่มีใบที่ลงได้ — แตะกองจั่ว';
  $('status').textContent = `${status} · คุณมี ${g.hand.length} ใบ (${me.score} แต้ม)`;
  $('status').className = myTurn ? 'mine' : '';

  $('uno').hidden = !(g.unoTarget === state.you || (myTurn && g.hand.length === 2 && g.playable.length && !g.saidUno));
  $('catch').hidden = !(g.unoTarget && g.unoTarget !== state.you);
  $('pass').hidden = !(myTurn && g.phase === 'drawn');

  const scroll = $('hand').scrollLeft;
  const order = { r: 0, y: 1, g: 2, b: 3, w: 4 };
  const sorted = [...g.hand].sort((a, b) => order[a.c] - order[b.c] || a.v.localeCompare(b.v));
  $('hand').replaceChildren(...sorted.map((c) => {
    const n = cardEl(c, 'button');
    if (g.playable.includes(c.id)) n.classList.add('can');
    n.onclick = () => {
      if (!g.playable.includes(c.id)) return toast(myTurn ? 'ใบนี้ยังลงไม่ได้' : 'ยังไม่ถึงตาคุณ');
      if (c.c === 'w') colorPicker((color) => act('play', { cardId: c.id, color }), true);
      else act('play', { cardId: c.id });
    };
    return n;
  }));
  $('hand').scrollLeft = scroll;

  renderPrompt(g, myTurn, nameOf);
}

function renderPrompt(g, myTurn, nameOf) {
  if (g.result) { peeking = false; return renderResult(g); }
  if (peeking || modalKind === 'rules') return;
  if (myTurn && g.phase === 'chooseColor') return colorPicker((color) => act('color', { color }), false);
  if (myTurn && g.phase === 'challenge') {
    const yes = el('button', 'btn g', 'ยอมจั่ว 4 ใบ');
    const no = el('button', 'btn r', 'ท้า! ว่าโกง');
    yes.onclick = () => { closeModal(); act('accept'); };
    no.onclick = () => { closeModal(); act('challenge'); };
    return openModal(el('h3', '', `${nameOf(g.pendingFrom)} ลง +4 ใส่คุณ`), el('p', 'hint', `สีใหม่คือ${CNAME[g.color]} · ถ้าท้าพลาดจะจั่ว 6 ใบ`), yes, no);
  }
  // ระหว่างเลือกสีของไพ่ตัวเอง ไม่ปิดหน้าต่าง ถ้ายังเป็นตาเรา
  if (!(myTurn && $('modalBody').querySelector('.colors'))) closeModal();
}

function renderResult(g) {
  const r = g.result;
  const nodes = [el('h2', '', g.phase === 'gameEnd' ? `🏆 ${r.name} ชนะเกม!` : `${r.name} ชนะรอบนี้`), el('p', '', `+${r.points} แต้ม`)];
  for (const p of [...r.hands].sort((a, b) => b.score - a.score)) {
    const mini = el('div', 'mini');
    p.hand.forEach((c) => mini.append(cardEl(c)));
    nodes.push(el('strong', '', `${p.name} — ${p.score} แต้ม`), mini);
  }
  if (g.phase === 'roundEnd') {
    const b = el('button', 'btn g', 'เล่นรอบต่อไป');
    b.onclick = () => send('nextRound', {});
    nodes.push(b);
  } else if (state.host === state.you) {
    const b = el('button', 'btn r', 'เล่นเกมใหม่');
    b.onclick = () => send('start', { target: g.target });
    if (state.members.filter((m) => m.online).length >= 2) nodes.push(b);
  } else nodes.push(el('p', 'hint', 'รอหัวห้องเริ่มเกมใหม่'));
  const x = el('button', 'link', 'ออกจากห้อง');
  x.onclick = () => send('leave', {}, goHome);
  openModal(...nodes, x);
}

// ---------- ปุ่ม ----------
$('create').onclick = () => enter('create');
$('join').onclick = () => enter('join');
$('code').onkeydown = (e) => { if (e.key === 'Enter') enter('join'); };
$('start').onclick = () => send('start', { target: Number($('target').value) });
$('deck').onclick = () => act('draw');
$('pass').onclick = () => act('pass');
$('uno').onclick = () => send('action', { type: 'uno' }, (r) => { if (r.ok) { $('uno').hidden = true; toast('ประกาศแล้ว!'); } });
$('catch').onclick = () => act('catch');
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
