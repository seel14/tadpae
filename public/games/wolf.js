'use strict';
// หน้าจอของเกมหมู่บ้านหมาป่า
(() => {
const ROLE = {
  wolf: ['หมาป่า', 'กลางคืนเลือกเหยื่อกับฝูง'], villager: ['ชาวบ้าน', 'คุยและโหวตหาหมาป่า'],
  seer: ['ผู้หยั่งรู้', 'กลางคืนส่อง 1 คนว่าเป็นหมาป่าไหม'], guard: ['หมอยา', 'กลางคืนปกป้อง 1 คน (ห้ามคนเดิมติดกัน)'],
  witch: ['แม่มด', 'มียาช่วย 1 ขวด ยาพิษ 1 ขวด'], hunter: ['นายพราน', 'ตายเมื่อไร ยิงพาไปได้ 1 คน'],
};
const P = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
// ภาพบทบาทแบบกระดาษตัด วาดเอง
const ART = {
  wolf: P('M10 8l18 14h24L70 8l-4 34-12 22-14 10-14-10-12-22z', '#6d6a78') + P('M28 36l10 6-10 3zM52 36l-10 6 10 3z', '#f2b632') + P('M34 60h12l-6 10z', '#3a2e2a'),
  villager: P('M14 74q4-28 26-28t26 28z', '#5aa469') + '<circle cx="40" cy="30" r="17" fill="#f3cfa4"/>' + P('M16 24q24-24 48 0l-8 4H24z', '#c98a0c'),
  seer: '<circle cx="40" cy="36" r="26" fill="#9bc4e8"/><circle cx="32" cy="28" r="7" fill="#fff" opacity=".8"/>' + P('M18 62h44l6 12H12z', '#7b5ea7'),
  guard: P('M40 6l28 10v22q0 24-28 36-28-12-28-36V16z', '#4a86c5') + P('M34 22h12v12h12v12H46v12H34V46H22V34h12z', '#fbf4e4'),
  witch: P('M40 6l14 40H26z', '#4b3a63') + P('M8 46h64v9H8z', '#4b3a63') + P('M28 56h24q10 8 4 18H24q-6-10 4-18z', '#5aa469'),
  hunter: '<path d="M22 8q38 32 0 64" fill="none" stroke="#8a5a32" stroke-width="7"/>' + P('M22 8l2 64h-4V8z', '#3a2e2a') + P('M14 37h44v-8l16 11-16 11v-8H14z', '#e4604e'),
  unknown: P('M14 74q4-28 26-28t26 28z', '#a9987f') + '<circle cx="40" cy="30" r="17" fill="#d9c7a8"/>',
  dead: P('M18 74V34q0-26 22-26t22 26v40z', '#9a9187') + P('M36 24h8v9h9v8h-9v17h-8V41h-9v-8h9z', '#fbf4e4'),
};
const art = (k) => `<svg viewBox="0 0 80 80" aria-hidden="true">${ART[k]}</svg>`;

let last = null;
let timer = null;
let endAt = 0;
let witch = { heal: false, poison: null, key: '' };
let seenChat = 0;

function tick() {
  const n = $('wTime');
  if (!n) return clearInterval(timer);
  const s = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  n.textContent = last && last.game.phase !== 'end' ? `⏳ ${s} วิ` : '';
}

function renderTable(state) {
  last = state;
  const g = state.game;
  const me = g.me;
  const nameOf = (id) => (g.players.find((p) => p.id === id) || {}).name || '';
  const night = g.phase === 'night' || g.phase === 'witch';
  $('stage').classList.toggle('night', night);
  $('info').textContent = `ห้อง ${state.code} · หมู่บ้านหมาป่า`;
  endAt = Date.now() + g.msLeft;

  const title = { night: `🌙 คืนที่ ${g.night}`, witch: `🌙 คืนที่ ${g.night} · แม่มดตื่น`, day: '☀️ กลางวัน: คุยหาหมาป่า', vote: '🗳️ โหวตขับไล่',
    hunter: '🏹 นายพรานกำลังเล็ง', end: g.winner === 'wolf' ? '🐺 ฝ่ายหมาป่าชนะ!' : '🏡 ฝ่ายหมู่บ้านชนะ!' };
  $('wPhase').textContent = title[g.phase];
  $('wRole').innerHTML = `${art(me.role)}<span></span>`;
  $('wRole').lastChild.textContent = `คุณคือ${ROLE[me.role][0]}${me.alive ? '' : ' (ตายแล้ว)'} · ${ROLE[me.role][1]}`;

  // กดที่ตัวละครเพื่อเลือกเป้า ตามช่วงและบทบาท
  let pick = null;       // (player) => action
  let chosen = null;
  let hint = '';
  const alive = me.alive;
  if (g.phase === 'night') {
    if (alive && me.role === 'wolf') { pick = (p) => p.role !== 'wolf' && { type: 'night', target: p.id }; chosen = g.wolfVotes[me.id]; hint = 'แตะเลือกเหยื่อคืนนี้'; }
    else if (alive && me.role === 'seer') { if (!g.nightPick) pick = (p) => p.id !== me.id && { type: 'night', target: p.id }; chosen = g.nightPick; hint = g.nightPick ? `${nameOf(g.nightPick)} ${g.seen[g.nightPick] ? 'เป็นหมาป่า! 🐺' : 'ไม่ใช่หมาป่า'}` : 'แตะเลือกคนที่จะส่อง'; }
    else if (alive && me.role === 'guard') { pick = (p) => p.id !== g.lastGuard && { type: 'night', target: p.id }; chosen = g.nightPick; hint = 'แตะเลือกคนที่จะปกป้อง'; }
    else hint = 'หลับตา… รอให้เช้า';
  } else if (g.phase === 'witch') {
    const key = `${state.code}-${g.night}`;
    if (witch.key !== key) witch = { heal: false, poison: null, key };
    if (alive && me.role === 'witch') {
      if (g.potions.poison) pick = (p) => p.id !== me.id && { local: () => { witch.poison = witch.poison === p.id ? null : p.id; } };
      chosen = witch.poison;
      hint = `${g.victim ? `คืนนี้ ${nameOf(g.victim)} ถูกหมาป่าเล่นงาน` : 'ไม่มีคนให้ช่วย'}${g.potions.poison ? ' · แตะคนที่จะวางยาพิษ (ไม่บังคับ)' : ''}`;
    } else hint = 'หลับตา… รอให้เช้า';
  } else if (g.phase === 'day') hint = alive ? `คุยกันในแชท แล้วกด "พร้อมโหวต" (พร้อมแล้ว ${g.ready.length})` : 'คุณเฝ้าดูได้ในฐานะวิญญาณ';
  else if (g.phase === 'vote') {
    if (alive) { pick = (p) => p.id !== me.id && { type: 'vote', target: p.id }; chosen = g.votes[me.id]; hint = 'แตะคนที่จะโหวตขับไล่'; }
    else hint = 'กำลังโหวต…';
  } else if (g.phase === 'hunter') {
    if (g.shooting) { pick = (p) => ({ type: 'shoot', target: p.id }); hint = 'คุณตายแล้ว! แตะคนที่จะยิง'; } else hint = 'รอนายพรานตัดสินใจ';
  }
  $('wHint').textContent = hint;

  const votes = g.votes || g.wolfVotes || {};
  $('wGrid').replaceChildren(...g.players.map((p) => {
    const action = pick && p.alive && pick(p);
    const b = el('button', `who${p.alive ? '' : ' dead'}${chosen === p.id ? ' sel' : ''}${action ? ' can' : ''}`);
    b.dataset.pid = p.id;
    b.disabled = !action;
    b.innerHTML = art(!p.alive ? 'dead' : p.role || 'unknown');
    b.append(el('b', '', p.name), el('small', '', p.id === me.id ? 'คุณ' : p.role ? ROLE[p.role][0]
      : g.seen && p.id in g.seen ? (g.seen[p.id] ? '🐺 หมาป่า' : '✔ ไม่ใช่') : g.ready.includes(p.id) ? 'พร้อม' : ''));
    const n = Object.values(votes).filter((v) => v === p.id).length;
    if (n) b.append(el('i', 'tally', String(n)));
    b.onclick = () => {
      if (action.local) { action.local(); renderTable(last); } else send('action', action);
    };
    return b;
  }));

  const actions = [];
  const button = (cls, text, fn) => { const b = el('button', `btn ${cls}`, text); b.onclick = fn; actions.push(b); };
  if (g.phase === 'day' && alive) button('g', g.ready.includes(me.id) ? 'รอคนอื่น…' : 'พร้อมโหวต', () => act('ready'));
  if (g.phase === 'vote' && alive) button('b', g.votes[me.id] === 'skip' ? '✓ งดออกเสียง' : 'งดออกเสียง', () => act('vote', { target: 'skip' }));
  if (g.phase === 'witch' && alive && me.role === 'witch') {
    if (g.potions.heal && g.victim) button(witch.heal ? 'y' : 'b', witch.heal ? '✓ ใช้ยาช่วย' : 'ใช้ยาช่วย', () => { witch.heal = !witch.heal; renderTable(last); });
    button('g', 'ยืนยัน', () => act('witch', { heal: witch.heal, poison: witch.poison }));
  }
  if (g.shooting) button('b', 'ไม่ยิง', () => act('shoot', {}));
  if (g.phase === 'end') actions.push(...endButtons(120));
  $('wActions').replaceChildren(...actions);

  const box = $('wChat');
  const bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.replaceChildren(...g.chat.map((c) => el('div', `msg ${c.channel}`, c.from ? `${c.channel === 'wolf' ? '🐺 ' : c.channel === 'dead' ? '👻 ' : ''}${c.from}: ${c.text}` : c.text)));
  const newest = g.chat.length ? g.chat[g.chat.length - 1].n : 0;
  if (bottom || newest !== seenChat) box.scrollTop = box.scrollHeight;
  seenChat = newest;

  const canTalk = g.phase === 'end' || !alive || (night ? g.phase === 'night' && me.role === 'wolf' : true);
  $('wText').disabled = !canTalk;
  $('wSend').disabled = !canTalk;
  $('wText').placeholder = !canTalk ? 'กลางคืนห้ามส่งเสียง' : !alive && g.phase !== 'end' ? 'คุยกับวิญญาณ…' : night ? 'กระซิบกับฝูงหมาป่า…' : 'พิมพ์ข้อความ…';
  tick();
}

const STAGE = `
  <div id="wTop"><strong id="wPhase"></strong><span id="wTime"></span></div>
  <div id="wRole"></div>
  <div id="wGrid"></div>
  <div id="wHint"></div>
  <div id="wActions"></div>
  <div id="wChat" aria-live="polite"></div>
  <form id="wForm"><input id="wText" maxlength="120" autocomplete="off" aria-label="ข้อความ"><button id="wSend" class="btn b">ส่ง</button></form>`;

GAMES.wolf = {
  rules: [
    'ผู้เล่น 5–12 คน แต่ละคนได้บทบาทลับ: หมาป่า 1–3 ตัว ที่เหลือเป็นฝ่ายหมู่บ้าน',
    'กลางคืน: หมาป่าเลือกเหยื่อ ผู้หยั่งรู้ส่อง หมอยาปกป้อง แม่มดใช้ยา',
    'กลางวัน: คุยกันในแชท (หรือคุยปากเปล่าถ้าอยู่ด้วยกัน) แล้วโหวตขับไล่ 1 คน เสียงเท่ากันไม่มีใครออก',
    'คนตายเปิดบทบาท และคุยได้เฉพาะกับคนตายด้วยกัน',
    'หมู่บ้านชนะเมื่อหมาป่าหมด · หมาป่าชนะเมื่อจำนวนเท่ากับหรือมากกว่าคนที่เหลือ',
    'บอตไม่เข้าใจข้อความที่พิมพ์ แต่ดูคะแนนโหวตและตามกระแสได้',
  ],
  mount(stage) {
    stage.innerHTML = STAGE;
    stage.classList.add('wolf');
    seenChat = 0;
    $('wForm').onsubmit = (e) => {
      e.preventDefault();
      const text = $('wText').value.trim();
      if (text) send('action', { type: 'chat', text }, (r) => { if (r.ok) $('wText').value = ''; });
    };
    clearInterval(timer);
    timer = setInterval(tick, 500);
    closeModal();
  },
  render: renderTable,
};
})();
