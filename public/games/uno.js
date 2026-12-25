'use strict';
// หน้าจอของเกม ตัดแปะ!
(() => {
const COL = { r: '#e4604e', y: '#f2b632', g: '#5aa469', b: '#4a86c5' };
const DARK = { r: '#b23f31', y: '#c98a0c', g: '#3b7a49', b: '#2f6299' };
const CNAME = { r: 'แดง', y: 'เหลือง', g: 'เขียว', b: 'น้ำเงิน' };

// ---------- วาดไพ่ (SVG กระดาษตัด) ----------
// แต่ละสีมีรูปทรงของตัวเอง แยกได้แม้ตาบอดสี
const SHAPE = {
  r: 'M50 36c8-18 34-8 28 9 18 1 21 28 4 34 11 15-7 35-22 24-3 19-31 17-32-1-17 10-35-12-22-25-18-9-9-36 10-32-3-20 25-28 34-9z', // ดอกไม้
  y: 'M50 25l10 17 19-7-2 20 20 6-14 14 13 16-20 4 1 21-18-10-9 18-11-17-18 9 1-20-20-4 13-15-14-15 20-5-2-21 20 8z',         // ดวงอาทิตย์
  g: 'M50 24C86 34 96 80 68 106c-6 6-12 9-18 10-6-1-12-4-18-10C4 80 14 34 50 24z',                                              // ใบไม้
  b: 'M5 110L36 42l13 20 14-32 32 80z',                                                                                        // ภูเขา
};
const ICON = {
  da: (s) => `<g fill="${s}"><rect x="32" y="52" width="22" height="32" rx="3" transform="rotate(-18 43 68)"/><rect x="44" y="56" width="22" height="32" rx="3"/><path d="M50 92h12v10h8L56 114 42 102h8z"/></g>`,
  se: (s) => `<g fill="none" stroke="${s}" stroke-width="6"><circle cx="50" cy="75" r="23"/><path d="M34 91L66 59M38 66l24 18"/></g>`,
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
  const label = card.v === 'd2' ? '+2' : card.v === 'wd4' ? '+4' : card.v === 'wd6' ? '+6' : card.v === 'swap' ? '⇆' : card.v === 'shuf' ? '↻' : card.v === 'wild' ? '★' : /^\d$/.test(card.v) ? card.v : '';
  const corner = label || { skip: '⊘', da: '⇊', se: '⊘⊘' }[card.v] || '⇄';
  let mid;
  if (wild) {
    mid = `<g stroke="#fbf4e4" stroke-width="3"><path d="M50 75L18 62 40 30z" fill="${COL.r}"/><path d="M50 75L40 30l40 14z" fill="${COL.y}"/>
      <path d="M50 75l30-31 6 46z" fill="${COL.b}"/><path d="M50 75l36 15-28 30z" fill="${COL.g}"/><path d="M50 75l8 45-40-18z" fill="${COL.r}"/><path d="M50 75l-32 27V62z" fill="${COL.y}"/></g>
      <circle cx="50" cy="75" r="22" fill="#fbf4e4"/>${txt(50, 86, /^wd/.test(card.v) ? 28 : 32, label, '#4a3f45')}`;
  } else {
    mid = `<path d="${SHAPE[card.c]}" fill="rgba(0,0,0,.28)" transform="translate(3 6)"/><path d="${SHAPE[card.c]}" fill="#fbf4e4"/>` +
      (ICON[card.v] ? `<g transform="translate(0 ${card.c === 'b' ? 8 : 0})">${ICON[card.v](dark)}</g>` : txt(50, card.c === 'b' ? 102 : 90, card.v === 'd2' ? 36 : 46, label, dark));
  }
  return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="${bg}"/>
    <path d="M6 118l20 6 18-5 22 9 28-6v15q0 7-7 7H13q-7 0-7-7z" fill="${dark}" opacity=".55"/>
    <g transform="translate(50 75) scale(.84) translate(-50 -75)">${mid}</g>${txt(19, 28, 19, corner, '#fff')}<g transform="rotate(180 81 128)">${txt(81, 134, 19, corner, '#fff')}</g></svg>`;
}
const describe = (c) => {
  const v = { skip: 'ข้าม', rev: 'ย้อนทิศ', d2: '+2', wild: 'เปลี่ยนสี', wd4: 'เปลี่ยนสี +4', da: 'ทิ้งยกสี', se: 'ข้ามทุกคน', swap: 'สลับมือ', shuf: 'เขย่ารวม', wd6: 'เปลี่ยนสี +6' }[c.v] || c.v;
  return c.c === 'w' ? v : `${CNAME[c.c]} ${v}`;
};
function cardEl(card, tag = 'div') {
  const n = el(tag, 'card');
  n.innerHTML = face(card); // card มาจากเซิร์ฟเวอร์ ค่าจำกัดตามสำรับ
  if (card) { n.title = describe(card); n.setAttribute('aria-label', describe(card)); }
  return n;
}


let peeking = false;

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

function renderTable(state) {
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
    box.dataset.pid = p.id;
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
      if (c.v === 'swap' && g.hand.length > 1) {
        const grid = el('div', 'choices');
        grid.append(...g.players.filter((p) => p.id !== state.you).map((p) => {
          const b = el('button', 'btn b', `${p.name} (${p.count} ใบ)`);
          b.onclick = () => { closeModal(); colorPicker((color) => act('play', { cardId: c.id, color, target: p.id }), true); };
          return b;
        }));
        const x = el('button', 'link', 'ยกเลิก');
        x.onclick = closeModal;
        openModal(el('h3', '', 'สลับมือกับใคร'), grid, x);
      } else if (c.c === 'w') colorPicker((color) => act('play', { cardId: c.id, color }), true);
      else act('play', { cardId: c.id });
    };
    return n;
  }));
  $('hand').scrollLeft = scroll;

  renderPrompt(g, myTurn, nameOf);
}

function renderPrompt(g, myTurn, nameOf) {
  if (g.result) { peeking = false; return renderResult(g); }
  if (peeking || isReading()) return;
  if (myTurn && g.phase === 'chooseColor') return colorPicker((color) => act('color', { color }), false);
  if (myTurn && g.phase === 'challenge') {
    const yes = el('button', 'btn g', 'ยอมจั่ว 4 ใบ');
    const no = el('button', 'btn r', 'ท้า! ว่าโกง');
    yes.onclick = () => { closeModal(); act('accept'); };
    no.onclick = () => { closeModal(); act('challenge'); };
    return openModal(el('h3', '', `${nameOf(g.pendingFrom)} ลง +4 ใส่คุณ`), el('p', 'hint', `สีใหม่คือ${CNAME[g.color]} · ถ้าท้าพลาดจะจั่ว 6 ใบ`), yes, no);
  }
  // ระหว่างเลือกสีของไพ่ตัวเอง ไม่ปิดหน้าต่าง ถ้ายังเป็นตาเรา
  if (!(myTurn && $('modalBody').querySelector('.colors, .choices'))) closeModal();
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
    b.onclick = () => act('nextRound');
    nodes.push(b);
  } else nodes.push(...endButtons(500 === g.target ? 500 : g.target));
  const x = el('button', 'link', 'ออกจากห้อง');
  x.onclick = () => send('leave', {}, goHome);
  openModal(...nodes, x);
}


const STAGE = `
  <section id="opps"></section>
  <section id="center">
    <button id="deck" class="pile" aria-label="จั่วไพ่"></button>
    <div id="discard" class="pile"></div>
    <div id="swatch"></div>
  </section>
  <div id="log" aria-live="polite"></div>
  <div id="status"></div>
  <div id="actions">
    <button id="uno" class="btn r">เหลือใบเดียว!</button>
    <button id="catch" class="btn y">จับ! ลืมประกาศ</button>
    <button id="pass" class="btn b">เก็บไว้ (จบตา)</button>
  </div>
  <section id="hand" aria-label="ไพ่ในมือ"></section>`;

GAMES.uno = {
  rules: [
    'แจกคนละ 7 ใบ ผลัดกันลงไพ่ที่สี ตัวเลข หรือสัญลักษณ์ตรงกับใบบนกอง',
    'ไม่ลงก็ได้ ให้จั่ว 1 ใบ ถ้าใบนั้นลงได้จะลงทันทีหรือเก็บไว้ก็ได้',
    'ข้าม = คนถัดไปเสียตา · ย้อนทิศ = กลับทาง (เล่น 2 คนเท่ากับข้าม)',
    '+2 = คนถัดไปจั่ว 2 ใบและเสียตา · ★ = เลือกสีใหม่ · ไม่มีการซ้อน +2/+4',
    '+4 ลงได้อย่างถูกกติกาเมื่อไม่มีสีที่ตรงกับกอง แต่แอบโกงได้ คนโดนมีสิทธิ์ท้า: โกงจริงคนลงจั่ว 4 ท้าพลาดคนท้าจั่ว 6',
    'เหลือ 2 ใบให้กด “เหลือใบเดียว!” ก่อนหรือทันทีหลังลง ถ้าถูกจับก่อนคนถัดไปเล่น จั่ว 2',
    'การ์ดพิเศษ: ⇊ ทิ้งยกสี = ทิ้งไพ่สีเดียวกันทั้งมือ · ⊘⊘ ข้ามทุกคน = คุณเล่นต่อ',
    '⇆ สลับมือกับคนที่เลือก · ↻ เขย่ารวมไพ่ทุกคนแล้วแจกใหม่ · +6 ลงได้ทุกเมื่อ ท้าไม่ได้',
    'หมดมือก่อนชนะรอบ ได้แต้มจากไพ่คนอื่น: เลข = ตามหน้าไพ่, ข้าม/ย้อน/+2 = 20, ★/+4 = 50',
  ],
  mount(stage) {
    stage.innerHTML = STAGE;
    stage.classList.remove('boom');
    lastTop = null;
    peeking = false;
    $('deck').onclick = () => act('draw');
    $('pass').onclick = () => act('pass');
    $('uno').onclick = () => send('action', { type: 'uno' }, (r) => { if (r.ok) { $('uno').hidden = true; toast('ประกาศแล้ว!'); } });
    $('catch').onclick = () => act('catch');
  },
  render: renderTable,
  private(r) {
    const box = el('div', 'mini');
    r.hand.forEach((c) => box.append(cardEl(c)));
    const b = el('button', 'btn b', 'ปิด');
    b.onclick = () => { peeking = false; closeModal(); rerender(); };
    peeking = true;
    openModal(el('h3', '', `ไพ่ของ ${r.name} (สีก่อนลง +4 คือ${CNAME[r.color]})`), box, b);
  },
};
let lastTop = null;
})();
