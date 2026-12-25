'use strict';
// หน้าจอของเกมสลาฟ
(() => {
const SUIT = [ // ดอกจิก ข้าวหลามตัด โพแดง โพดำ: สีต่างกันสี่สีให้อ่านง่าย
  { sym: '♣', name: 'ดอกจิก', fill: '#3b7a49', path: 'M50 14a19 19 0 0 1 12 34 19 19 0 1 1-6 33l6 19H38l6-19a19 19 0 1 1-6-33 19 19 0 0 1 12-34z' },
  { sym: '♦', name: 'ข้าวหลามตัด', fill: '#d9741f', path: 'M50 10l34 45-34 45-34-45z' },
  { sym: '♥', name: 'โพแดง', fill: '#c8402f', path: 'M50 98C6 68 6 38 22 24c12-10 24-3 28 9 4-12 16-19 28-9 16 14 16 44-28 74z' },
  { sym: '♠', name: 'โพดำ', fill: '#33405e', path: 'M50 10c44 30 44 60 28 70-9 6-19 3-24-4l7 24H39l7-24c-5 7-15 10-24 4-16-10-16-40 28-70z' },
];
const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
const rankName = (r) => RANK[r] || String(r);
const value = (c) => c.r * 4 + c.s;

function face(c) {
  const s = SUIT[c.s];
  const crown = c.r >= 11 && c.r <= 13 ? '<path d="M30 58V36l10 10 10-17 10 17 10-10v22z" fill="#f2b632" stroke="#fbf4e4" stroke-width="3"/>' : '';
  const star = c.r === 15 ? '<path d="M50 30l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#f2b632" stroke="#fbf4e4" stroke-width="3"/>' : '';
  return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="#fbf4e4"/>
    <path d="M6 122l22 5 20-6 24 8 22-5v13q0 7-7 7H13q-7 0-7-7z" fill="${s.fill}" opacity=".22"/>
    <text x="24" y="36" font-size="${c.r === 10 ? 30 : 34}" text-anchor="middle" font-family="Mali,sans-serif" font-weight="700" fill="${s.fill}">${rankName(c.r)}</text>
    <path d="${s.path}" fill="${s.fill}" transform="translate(12 40) scale(.24)"/>
    <g transform="translate(24 56) scale(.62)"><path d="${s.path}" fill="rgba(0,0,0,.2)" transform="translate(4 6)"/><path d="${s.path}" fill="${s.fill}"/></g>
    <g transform="translate(20 41) scale(.82)">${crown}${star}</g></svg>`;
}
function cardEl(c, tag = 'div') {
  const n = el(tag, 'card');
  n.innerHTML = face(c); // ค่าจากสำรับของเซิร์ฟเวอร์
  const text = `${rankName(c.r)} ${SUIT[c.s].name}`;
  n.title = text; n.setAttribute('aria-label', text);
  return n;
}

let picked = [];
let lastPile = '';
let last = null;

// กติกาเดียวกับเซิร์ฟเวอร์ ใช้ทำให้ไพ่ที่ลงไม่ได้เป็นสีเทา
function beats(cards, g) {
  if (!cards.length || cards.length > 4 || cards.some((c) => c.r !== cards[0].r)) return false;
  if (!g.pile) return !g.mustInclude || cards.some((c) => c.id === g.mustInclude);
  const pile = g.pile.cards;
  if (cards.length === pile.length) return Math.max(...cards.map(value)) > Math.max(...pile.map(value));
  return g.house && ((pile.length === 1 && cards.length === 3) || (pile.length === 2 && cards.length === 4));
}
// ชุดที่ลงได้ซึ่งมีใบนี้อยู่ (คืนชุดเล็กสุด)
function comboWith(card, g) {
  const rest = g.hand.filter((c) => c.r === card.r && c.id !== card.id).sort((a, b) => value(a) - value(b));
  const sizes = !g.pile ? [1, 2, 3, 4] : [g.pile.cards.length, ...(g.house && g.pile.cards.length < 3 ? [g.pile.cards.length === 1 ? 3 : 4] : [])];
  for (const size of sizes) {
    if (size - 1 > rest.length) continue;
    // ลองใบคู่จากเล็กไปใหญ่
    for (let at = 0; at + size - 1 <= rest.length; at++) {
      const set = [card, ...rest.slice(at, at + size - 1)];
      if (beats(set, g)) return set;
    }
  }
  return null;
}

function renderTable(state) {
  last = state;
  const g = state.game;
  const myTurn = g.turn === state.you;
  const nameOf = (id) => (g.players.find((p) => p.id === id) || {}).name || '';
  const online = (id) => (state.members.find((m) => m.id === id) || {}).online;
  $('info').textContent = `ห้อง ${state.code} · รอบ ${g.round}/${g.rounds}`;

  const at = g.players.findIndex((p) => p.id === state.you);
  const me = g.players[at];
  $('opps').classList.toggle('crowd', g.players.length > 4);
  $('opps').replaceChildren(...[...g.players.slice(at + 1), ...g.players.slice(0, at)].map((p) => {
    const box = el('div', `opp${p.id === g.turn ? ' turn' : ''}${online(p.id) ? '' : ' off'}${p.passed || p.done ? ' passed' : ''}`);
    box.dataset.pid = p.id;
    const fan = el('div', 'fan');
    for (let i = 0; i < Math.min(p.count, g.players.length > 4 ? 6 : 10); i++) fan.append(el('i'));
    box.append(el('div', 'who', p.name + (online(p.id) ? '' : ' (หลุด)')), fan,
      el('div', '', `${p.count} ใบ · ${p.score} แต้ม`), el('div', 'title', p.passed ? 'ผ่าน' : p.title));
    return box;
  }));

  const key = g.pile ? g.pile.cards.map((c) => c.id).join() : '';
  if (g.pile) {
    const row = el('div', 'set');
    g.pile.cards.forEach((c) => { const n = cardEl(c); if (key !== lastPile) n.classList.add('drop'); row.append(n); });
    $('pile').replaceChildren(row, el('small', '', `${nameOf(g.pile.by)} ลงไว้`));
  } else $('pile').replaceChildren(el('small', '', g.phase === 'play' ? 'กองว่าง' : ''));
  if (key !== lastPile) { picked = []; lastPile = key; }

  $('log').replaceChildren(...logLines.map((t) => el('div', '', t)));

  picked = picked.filter((id) => g.hand.some((c) => c.id === id));
  const chosen = g.hand.filter((c) => picked.includes(c.id));
  let status;
  if (g.phase === 'exchange') status = g.give ? `เลือกไพ่ ${g.give.k} ใบคืนให้ ${g.give.to}` : `รอ ${g.waiting.join(', ')} คืนไพ่`;
  else if (!myTurn) status = `ตาของ ${nameOf(g.turn)}`;
  else if (!g.pile) status = g.mustInclude ? 'คุณเริ่มก่อน! ต้องมีไพ่เล็กสุด' : 'คุณเริ่มกอง ลงอะไรก็ได้';
  else status = g.hand.some((c) => comboWith(c, g)) ? 'ตาคุณแล้ว!' : 'ไม่มีไพ่ที่ทับได้ กดผ่าน';
  if (me.done) status = `คุณหมดมือแล้ว (${me.title})`;
  $('status').textContent = `${status} · คุณมี ${g.hand.length} ใบ`;
  $('status').className = myTurn || g.give ? 'mine' : '';

  const giving = g.phase === 'exchange' && !!g.give;
  $('playBtn').hidden = !(giving || myTurn);
  $('playBtn').textContent = giving ? `คืนไพ่ (${chosen.length}/${g.give.k})` : chosen.length ? `ลง ${chosen.length} ใบ` : 'เลือกไพ่';
  $('playBtn').disabled = giving ? chosen.length !== g.give.k : !beats(chosen, g);
  $('passBtn').hidden = !(myTurn && g.pile);

  const scroll = $('hand').scrollTop;
  $('hand').replaceChildren(...g.hand.map((c) => {
    const n = cardEl(c, 'button');
    const usable = giving || (myTurn && (picked.includes(c.id) || !!comboWith(c, g)));
    // ยังไม่ถึงตาเรา ให้เห็นไพ่ปกติ (กดไม่ได้)
    if (usable) n.classList.add('can'); else if (myTurn) n.classList.add('no');
    n.disabled = !usable;
    if (picked.includes(c.id)) n.classList.add('sel');
    if (g.got.includes(c.id)) n.classList.add('got');
    n.onclick = () => toggle(c, g);
    return n;
  }));
  $('hand').scrollTop = scroll;

  renderPrompt(g);
}

function toggle(card, g) {
  if (picked.includes(card.id)) picked = picked.filter((id) => id !== card.id);
  else if (g.give) { picked.push(card.id); if (picked.length > g.give.k) picked.shift(); }
  else {
    const chosen = g.hand.filter((c) => picked.includes(c.id));
    if (chosen.length && chosen[0].r === card.r && chosen.length < 4) picked.push(card.id);
    else picked = (comboWith(card, g) || [card]).map((c) => c.id); // เลือกคู่/ตองให้อัตโนมัติตามกอง
  }
  renderTable(last);
}

function renderPrompt(g) {
  if (isReading()) return;
  if (!g.result || (g.phase !== 'roundEnd' && g.phase !== 'gameEnd')) return closeModal();
  const end = g.phase === 'gameEnd';
  const winner = g.players.find((p) => p.id === g.winner);
  const nodes = [el('h2', '', end ? `🏆 ${winner ? winner.name : ''} ชนะเกม!` : `จบรอบ ${g.round}`)];
  const list = el('ol', 'ranks');
  g.result.ranking.forEach((x) => list.append(el('li', '', `${x.title}: ${x.name} · +${x.points} (รวม ${x.score})`)));
  nodes.push(list);
  if (end) nodes.push(...endButtons(g.rounds));
  else {
    const b = el('button', 'btn g', 'เล่นรอบต่อไป');
    b.onclick = () => act('nextRound');
    nodes.push(b);
  }
  const x = el('button', 'link', 'ออกจากห้อง');
  x.onclick = () => send('leave', {}, goHome);
  openModal(...nodes, x);
}

const STAGE = `
  <section id="opps"></section>
  <section id="center"><div id="pile"></div></section>
  <div id="log" aria-live="polite"></div>
  <div id="status"></div>
  <div id="actions">
    <button id="playBtn" class="btn g">เลือกไพ่</button>
    <button id="passBtn" class="btn b">ผ่าน</button>
  </div>
  <section id="hand" aria-label="ไพ่ในมือ"></section>`;

GAMES.slave = {
  rules: [
    'ไพ่เล็กไปใหญ่: 3 4 5 6 7 8 9 10 J Q K A 2 · ดอก: ♣ < ♦ < ♥ < ♠',
    'ลงเดี่ยว คู่ ตอง หรือโฟร์ คนถัดไปต้องลงจำนวนเท่ากันที่ใหญ่กว่า หรือกดผ่าน',
    'ผ่านแล้วต้องรอจนล้างกอง คนที่ลงล่าสุดได้เริ่มกองใหม่',
    'หมดมือตามลำดับได้ตำแหน่ง คิง → ควีน → รองสลาฟ → สลาฟ (3 คน: คิง ประชาชน สลาฟ · 5 คนขึ้นไปคนกลางเป็นประชาชน) เล่นได้ 2–8 คน',
    'รอบถัดไป สลาฟส่งไพ่ใหญ่สุด 2 ใบให้คิง คิงคืนใบไหนก็ได้ 2 ใบ (รองสลาฟ-ควีน 1 ใบ, เล่น 2 คน 1 ใบ)',
    'กติกาเสริม: ตองกินเดี่ยว โฟร์กินคู่ · ถ้าคิงเดิมไม่ได้หมดมือคนแรก จะตกเป็นสลาฟทันที',
    'ได้แต้มตามอันดับทุกรอบ ครบจำนวนรอบใครแต้มมากสุดชนะ',
  ],
  mount(stage) {
    stage.innerHTML = STAGE;
    stage.classList.add('slave');
    picked = []; lastPile = '';
    $('playBtn').onclick = () => {
      const g = last.game;
      act(g.give ? 'give' : 'play', { cards: picked });
    };
    $('passBtn').onclick = () => act('pass');
  },
  render: renderTable,
};
})();
