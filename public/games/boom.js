'use strict';
// หน้าจอของเกม ประทัดซ่อน!
(() => {
  const INFO = {
    bomb: { name: 'ประทัด', hint: 'โดนแล้วตกรอบ', bg: '#3a2e2a' },
    defuse: { name: 'ตัดชนวน', hint: 'รอดจากประทัด', bg: '#5aa469' },
    attack: { name: 'โยนงาน', hint: 'คนถัดไปเล่น 2 ตา', bg: '#e4604e' },
    skip: { name: 'ย่องผ่าน', hint: 'จบตาไม่ต้องจั่ว', bg: '#4a86c5' },
    favor: { name: 'ขอหน่อย', hint: 'เพื่อนให้ไพ่ 1 ใบ', bg: '#d9799b' },
    shuffle: { name: 'เขย่ากอง', hint: 'สับกองจั่ว', bg: '#c98a0c' },
    future: { name: 'ส่องกล้อง', hint: 'ดู 3 ใบบน', bg: '#7b5ea7' },
    nope: { name: 'ไม่ได้จ้ะ', hint: 'ค้านคำสั่งได้ทุกตา', bg: '#8a6a52' },
    reverse: { name: 'ย้อนรอย', hint: 'สลับทิศ ไม่ต้องจั่ว', bg: '#2f7f8f' },
    bottom: { name: 'ล้วงก้นกอง', hint: 'จั่วใบล่างสุด', bg: '#5d6d7e' },
    target: { name: 'ชี้เป้า', hint: 'เลือกคนเล่น 2 ตา', bg: '#b23f31' },
    alter: { name: 'จัดคิว', hint: 'เรียง 3 ใบบน', bg: '#4b4a8f' },
    super: { name: 'เผ่นเลย', hint: 'ข้ามทุกตาที่ค้าง', bg: '#2f6299' },
    swapdeck: { name: 'พลิกกอง', hint: 'สลับใบบน-ล่าง', bg: '#8c6d1f' },
    feral: { name: 'กระดาษเปล่า', hint: 'แทนสัตว์ในคู่/ตอง', bg: '#9a9187' },
    crane: { name: 'นกพับ', hint: 'สะสมคู่/ตอง', bg: '#3f9d9a' },
    frog: { name: 'กบพับ', hint: 'สะสมคู่/ตอง', bg: '#7ea23c' },
    fish: { name: 'ปลาพับ', hint: 'สะสมคู่/ตอง', bg: '#5773b8' },
    rabbit: { name: 'กระต่ายพับ', hint: 'สะสมคู่/ตอง', bg: '#b0689c' },
    boat: { name: 'เรือพับ', hint: 'สะสมคู่/ตอง', bg: '#cf7a3b' },
  };
  // ลายกระดาษตัดของแต่ละใบ (กรอบ 80×80) c = กระดาษครีม, d = เงา
  const c = '#fbf4e4';
  const d = 'rgba(58,46,42,.3)';
  const P = (path, fill = c) => `<path d="${path}" fill="${fill}"/>`;
  const L = (path, w = 7) => `<path d="${path}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const ART = {
    reverse: L('M16 30h40q14 0 14 14M64 54H24q-14 0-14-14') + P('M28 16L8 30l20 14zM52 40l20 14-20 14z'),
    bottom: P('M16 8h48v12H16zM16 24h48v12H16z', d) + P('M16 40h48v12H16z', '#f2b632') + P('M32 56h16v8h12L40 80 20 64h12z'),
    target: `<g fill="none" stroke="${c}" stroke-width="6"><circle cx="40" cy="40" r="28"/><circle cx="40" cy="40" r="12"/></g>` + L('M40 2v18M40 60v18M2 40h18M60 40h18'),
    alter: P('M6 20h22v40H6z') + P('M30 20h22v40H30z', '#f2b632') + P('M54 20h22v40H54z') + L('M16 70q24 14 48 0', 5),
    super: P('M8 16l26 24-26 24zM34 16l26 24-26 24z') + P('M62 16h10v48H62z'),
    swapdeck: L('M24 14v50M56 66V16') + P('M10 26l14-22 14 22zM42 54l14 22 14-22z'),
    feral: P('M14 8h40l14 14v50H14z') + P('M54 8l14 14H54z', d) + L('M30 34q10-14 20 0-2 8-10 12v8M40 62v6', 6).replaceAll(c, '#9a9187'),
    bomb: P('M27 34h26v38H27z', '#e4604e') + P('M27 44h26v6H27zM27 60h26v6H27z') + `<path d="M40 34q0-16 16-18" stroke="${c}" stroke-width="3" fill="none"/>` + P('M58 4l3 9 9-4-5 9 8 5-10 1 1 10-7-8-7 6 3-10-9-3 10-2z', '#f2b632'),
    defuse: `<g stroke="${c}" stroke-width="7" fill="none"><circle cx="24" cy="60" r="10"/><circle cx="56" cy="60" r="10"/><path d="M31 52L56 12M49 52L24 12"/></g>`,
    attack: P('M10 30h34V16l28 24-28 24V50H10z'),
    skip: P('M24 14c10 0 14 10 10 20s-14 12-18 4-2-24 8-24zM54 38c10 0 14 10 10 20s-14 12-18 4-2-24 8-24z') + P('M14 48l14 2-3 8-10-2zM44 72l14 2-3 6-10-2z'),
    favor: P('M14 44q12-4 22 6h18q8 6-2 10H34l30 0 12-10q8 4-4 16l-14 10H30l-16-8z') + P('M40 8l16 6-6 24-16-6z', '#f2b632'),
    shuffle: `<g stroke="${c}" stroke-width="7" fill="none"><path d="M10 24h14l30 34h12M10 58h14l30-34h12"/></g>` + P('M60 14l16 10-16 10zM60 48l16 10-16 10z'),
    future: P('M8 34l44-18 8 22-44 18z') + P('M52 12l14-6 10 28-14 6z', '#f2b632') + `<path d="M30 52L18 76M34 50l14 26" stroke="${c}" stroke-width="5"/>`,
    nope: P('M26 6h28l20 20v28L54 74H26L6 54V26z') + P('M24 34h32v12H24z', '#e4604e'),
    crane: P('M4 44l28 6 8-42 8 42 28-26-16 40-20 12-20-10z') + P('M40 8l8 42-8 22z', d),
    frog: P('M40 20l18 14 18-8-10 24 8 22-20-12-14 14-14-14L6 72l8-22L4 26l18 8z') + '<circle cx="30" cy="30" r="4" fill="#3a2e2a"/><circle cx="50" cy="30" r="4" fill="#3a2e2a"/>',
    fish: P('M6 40l26-24 26 18 18-16v44L58 46 32 64z') + P('M32 16v48L6 40z', d) + '<circle cx="24" cy="34" r="3.5" fill="#3a2e2a"/>',
    rabbit: P('M22 4l14 30h8L58 4l2 36 10 18-30 18-30-18 10-18z') + '<circle cx="31" cy="52" r="3.5" fill="#3a2e2a"/><circle cx="49" cy="52" r="3.5" fill="#3a2e2a"/>',
    boat: P('M4 50h72L60 70H20z') + P('M40 8l22 38H40z') + P('M40 8L20 46h20z', '#ffe78a'),
  };

  function face(kind) {
    if (!kind) {
      return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="#8a6a52"/><path d="M14 24h72M14 126h72" stroke="${c}" stroke-width="3" stroke-dasharray="6 6"/><g transform="translate(10 32)">${ART.bomb}</g></svg>`;
    }
    const i = INFO[kind];
    return `<svg viewBox="0 0 100 150"><rect x="6" y="6" width="88" height="138" rx="7" fill="${i.bg}"/>
      <g transform="translate(13 30) scale(.93)" style="filter:drop-shadow(2px 4px 0 ${d})">${ART[kind]}</g>
      <path d="M10 110l80-3v30H10z" fill="${c}"/>
      <g font-family="Mali,sans-serif" font-weight="700" text-anchor="middle"><text x="50" y="25" font-size="15" fill="#fff">${i.name}</text>
      <text x="50" y="127" font-size="8.5" fill="#3a2e2a">${i.hint}</text></g></svg>`;
  }
  function cardEl(card, tag = 'div') {
    const known = card && Object.hasOwn(INFO, card.kind);
    const n = el(tag, 'card');
    n.innerHTML = face(known ? card.kind : null);
    if (known) { n.title = `${INFO[card.kind].name}: ${INFO[card.kind].hint}`; n.setAttribute('aria-label', INFO[card.kind].name); }
    return n;
  }
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.onclick = fn; return b; };
  const cancel = () => button('link', 'ยกเลิก', () => { asking = false; closeModal(); });

  let selected = new Set();
  let asking = false;   // กำลังเปิดหน้าต่างเลือกเป้าหมาย
  let peeking = false;  // กำลังดูไพ่ส่วนตัว
  let notes = [];
  let endsAt = 0;
  let timer = null;
  let last = null;

  const STAGE = `
    <section id="opps"></section>
    <section id="center">
      <button id="deck" class="pile" aria-label="จั่วไพ่"></button>
      <div id="discard" class="pile"></div>
      <div class="info-col"><div id="count" class="bombcount"></div></div>
    </section>
    <div class="timer" id="timer" hidden><i></i></div>
    <div id="log" aria-live="polite"></div>
    <div id="status"></div>
    <div id="actions">
      <button id="playBtn" class="btn g"></button>
      <button id="nopeBtn" class="btn r">ไม่ได้จ้ะ!</button>
      <button id="passBtn" class="btn b">ปล่อยผ่าน</button>
    </div>
    <section id="hand" aria-label="ไพ่ในมือ"></section>`;

  // ดูว่าไพ่ที่เลือกเป็นชุดอะไร
  const EXTRA = ['reverse', 'bottom', 'target', 'alter', 'super', 'swapdeck', 'feral'];
  const SINGLE = ['attack', 'skip', 'favor', 'shuffle', 'future', 'reverse', 'bottom', 'target', 'alter', 'super', 'swapdeck'];
  const ANIMALS = ['crane', 'frog', 'fish', 'rabbit', 'boat'];
  // คู่/ตอง: ชนิดเดียวกัน หรือสัตว์ชนิดเดียวกันบวกกระดาษเปล่า
  function isMatch(cards) {
    const real = new Set(cards.filter((x) => x.kind !== 'feral').map((x) => x.kind));
    if (!real.size) return true;
    return real.size === 1 && (cards.every((x) => x.kind !== 'feral') || ANIMALS.includes([...real][0]));
  }
  function combo(cards) {
    if (cards.length === 1 && SINGLE.includes(cards[0].kind)) return cards[0].kind;
    if (cards.length === 2 && isMatch(cards)) return 'pair';
    if (cards.length === 3 && isMatch(cards)) return 'triple';
    if (cards.length === 5 && new Set(cards.map((x) => x.kind)).size === 5) return 'five';
    return null;
  }
  const hasFriend = (g) => g.players.some((p) => p.alive && p.id !== last.you && p.count);
  const fivePossible = (g) => new Set(g.hand.map((x) => x.kind)).size >= 5 && g.discard.some((x) => x.kind !== 'bomb');
  // ใบนี้ใช้ได้ไหมในตาตัวเอง: ลงเดี่ยว ลงคู่/ตอง หรือเป็นส่วนของชุด 5 ใบ
  function usable(card, g) {
    const friends = hasFriend(g);
    if (card.kind === 'target') return g.players.some((p) => p.alive && p.id !== last.you) || fivePossible(g);
    if (SINGLE.includes(card.kind) && card.kind !== 'favor') return true;
    if (card.kind === 'favor' && friends) return true;
    if (friends && g.hand.some((x) => x.id !== card.id && isMatch([card, x]))) return true;
    return fivePossible(g);
  }
  // ใบนี้เลือกเพิ่มจากที่เลือกไว้ได้ไหม (ไม่ได้ = เริ่มเลือกใหม่)
  function joins(card, picked, g) {
    const all = [...picked, card];
    if (all.length === 1) return true;
    if (all.length <= 3 && isMatch(all)) return hasFriend(g);
    return all.length <= 5 && new Set(all.map((x) => x.kind)).size === all.length && fivePossible(g);
  }

  function choose(title, nodes, cls = 'choices') {
    const box = el('div', cls);
    box.append(...nodes);
    asking = true;
    openModal(el('h3', '', title), box, cancel());
  }

  function playSelected() {
    const g = last.game;
    const cards = g.hand.filter((x) => selected.has(x.id));
    const type = combo(cards);
    if (!type) return;
    const go = (extra = {}) => { asking = false; closeModal(); act('play', { cards: cards.map((x) => x.id), ...extra }); selected = new Set(); };
    const friends = (next) => choose('เลือกเพื่อน', g.players
      .filter((p) => p.alive && p.id !== last.you && p.count)
      .map((p) => button('btn b', `${p.name} (${p.count})`, () => next(p.id))));

    if (type === 'favor' || type === 'pair') return friends((target) => go({ target }));
    if (type === 'target') {
      return choose('ชี้เป้าใคร', g.players.filter((p) => p.alive && p.id !== last.you)
        .map((p) => button('btn r', p.name, () => go({ target: p.id }))));
    }
    if (type === 'triple') {
      return friends((target) => choose('ขอไพ่อะไร', Object.keys(INFO).filter((k) => k !== 'bomb' && (g.extras || !EXTRA.includes(k)))
        .map((want) => button('btn y', INFO[want].name, () => go({ target, want })))));
    }
    if (type === 'five') {
      const pile = g.discard.filter((x) => x.kind !== 'bomb');
      if (!pile.length) return toast('กองทิ้งยังไม่มีไพ่ให้เก็บ');
      return choose('เลือกไพ่จากกองทิ้ง', pile.map((x) => { const n = cardEl(x, 'button'); n.onclick = () => go({ pick: x.id }); return n; }), 'picks');
    }
    go();
  }

  function tick() {
    const left = Math.max(0, endsAt - Date.now());
    const bar = document.querySelector('#timer i');
    if (bar) bar.style.transform = `scaleX(${Math.min(1, left / 6000)})`;
    if (!left) { clearInterval(timer); timer = null; }
  }

  function prompt(g, nameOf) {
    if (g.phase === 'gameEnd') {
      asking = false; peeking = false;
      const nodes = [el('h2', '', g.winner ? `🏆 ${nameOf(g.winner)} รอดคนสุดท้าย!` : 'จบเกม'), ...endButtons()];
      nodes.push(button('link', 'ออกจากห้อง', () => send('leave', {}, goHome)));
      return openModal(...nodes);
    }
    if (isReading()) return;
    // ช่วงค้านมีเวลาจำกัด อย่าให้หน้าต่างบังปุ่ม
    if (g.phase === 'window' && g.pending.lastBy !== last.you) { asking = false; peeking = false; return closeModal(); }
    if (peeking) return;
    if (notes.length) {
      const note = notes[0];
      const box = el('div', 'picks');
      note.cards.forEach((x) => box.append(cardEl(x)));
      peeking = true;
      return openModal(el('h3', '', note.title), box, button('btn b', 'รับทราบ', () => { notes.shift(); peeking = false; closeModal(); rerender(); }));
    }
    const you = last.you;
    if (g.phase === 'defuse' && g.turn === you) {
      asking = false;
      const spots = [[0, 'บนสุด (คนถัดไปโดน!)'], [1, 'ใบที่ 2'], [2, 'ใบที่ 3'], [Math.floor(g.deckCount / 2), 'กลางกอง'], [g.deckCount, 'ล่างสุด'], [Math.floor(Math.random() * (g.deckCount + 1)), 'สุ่ม']]
        .filter(([pos]) => pos <= g.deckCount);
      const box = el('div', 'choices');
      box.append(...spots.map(([pos, label]) => button('btn y', label, () => { closeModal(); act('insert', { pos }); })));
      return openModal(el('h3', '', 'ซ่อนประทัดไว้ตรงไหน?'), el('p', 'hint', `กองมี ${g.deckCount} ใบ ไม่มีใครเห็นว่าคุณวางตรงไหน`), box);
    }
    if (g.phase === 'alter' && g.peek) {
      asking = false;
      const order = [];
      const box = el('div', 'picks');
      const draw = () => box.replaceChildren(...g.peek.map((x) => {
        const n = cardEl(x, 'button');
        const at = order.indexOf(x.id);
        if (at >= 0) n.append(el('b', 'num', String(at + 1)));
        n.onclick = () => {
          if (at >= 0) order.splice(at, 1); else order.push(x.id);
          draw();
          if (order.length === g.peek.length) { closeModal(); act('arrange', { order }); }
        };
        return n;
      }));
      draw();
      return openModal(el('h3', '', 'จัดคิวใหม่'), el('p', 'hint', 'แตะตามลำดับที่จะให้จั่ว (ใบแรกอยู่บนสุด)'), box);
    }
    if (g.phase === 'favor' && g.pending.target === you) {
      asking = false;
      const box = el('div', 'picks');
      box.append(...g.hand.map((x) => { const n = cardEl(x, 'button'); n.onclick = () => { closeModal(); act('give', { cardId: x.id }); }; return n; }));
      return openModal(el('h3', '', `${nameOf(g.pending.from)} ขอไพ่ เลือกให้ 1 ใบ`), box);
    }
    if (asking && g.turn === you && g.phase === 'turn') return;
    asking = false;
    closeModal();
  }

  function render(state) {
    last = state;
    const g = state.game;
    const nameOf = (id) => (g.players.find((p) => p.id === id) || {}).name || '';
    const online = (id) => (state.members.find((m) => m.id === id) || {}).online;
    const myTurn = g.turn === state.you;
    selected = new Set([...selected].filter((id) => g.hand.some((x) => x.id === id)));
    $('info').textContent = `ห้อง ${state.code} · ประทัดซ่อน!`;

    const at = g.players.findIndex((p) => p.id === state.you);
    const others = [...g.players.slice(at + 1), ...g.players.slice(0, at)];
    $('opps').replaceChildren(...others.map((p) => {
      const box = el('div', `opp${p.id === g.turn ? ' turn' : ''}${p.alive ? '' : ' dead'}${online(p.id) ? '' : ' off'}`);
      box.dataset.pid = p.id;
    const fan = el('div', 'fan');
      for (let i = 0; i < Math.min(p.count, 10); i++) fan.append(el('i'));
      box.append(el('div', 'who', p.name + (online(p.id) ? '' : ' (หลุด)')), fan, el('div', '', p.alive ? `${p.count} ใบ` : 'ตกรอบ'));
      return box;
    }));

    const canDraw = myTurn && g.phase === 'turn';
    $('deck').className = 'pile' + (canDraw ? ' can' : '');
    $('deck').disabled = !canDraw;
    $('deck').replaceChildren(cardEl(null));
    const top = g.discard[g.discard.length - 1];
    $('discard').replaceChildren(...(top ? [cardEl(top)] : []));
    $('count').textContent = `กอง ${g.deckCount} ใบ · ประทัด ${g.bombs}`;

    $('log').replaceChildren(...logLines.map((t) => el('div', '', t)));

    const inWindow = g.phase === 'window';
    $('timer').hidden = !inWindow;
    clearInterval(timer);
    timer = null;
    if (inWindow) { endsAt = Date.now() + g.pending.msLeft; tick(); timer = setInterval(tick, 100); }

    let status;
    if (!g.alive) status = 'คุณตกรอบแล้ว ดูเพื่อนเล่นต่อได้';
    else if (inWindow) status = g.pending.lastBy === state.you ? 'รอดูว่าจะมีใครค้าน…' : 'จะค้านคำสั่งนี้ไหม?';
    else if (g.phase === 'favor') status = `รอ ${nameOf(g.pending.target)} ให้ไพ่`;
    else if (g.phase === 'alter') status = `${nameOf(g.turn)} กำลังจัดคิวไพ่`;
    else if (g.phase === 'defuse') status = `${nameOf(g.turn)} กำลังซ่อนประทัด`;
    else if (myTurn) status = `ตาคุณ${g.turnsLeft > 1 ? ` (เหลือ ${g.turnsLeft} ตา)` : ''} — ลงไพ่ หรือแตะกองเพื่อจั่วจบตา`;
    else status = `ตาของ ${nameOf(g.turn)}${g.turnsLeft > 1 ? ` (${g.turnsLeft} ตา)` : ''}`;
    $('status').textContent = status;
    $('status').className = myTurn ? 'mine' : '';

    const type = combo(g.hand.filter((x) => selected.has(x.id)));
    const label = { pair: 'ลงคู่: หยิบสุ่ม 1 ใบ', triple: 'ลงตอง: ขอไพ่ที่ระบุ', five: 'ลง 5 ใบ: เก็บจากกองทิ้ง' };
    $('playBtn').hidden = !(canDraw && selected.size);
    $('playBtn').disabled = !type;
    $('playBtn').textContent = type ? label[type] || `ลง ${INFO[type].name}` : 'เลือกใบคู่เพิ่ม';
    const canReact = inWindow && g.alive && g.pending.lastBy !== state.you;
    $('nopeBtn').hidden = !(canReact && g.hand.some((x) => x.kind === 'nope'));
    $('passBtn').hidden = !(canReact && !g.pending.passed);

    const scroll = $('hand').scrollLeft;
    const order = Object.keys(INFO);
    $('hand').replaceChildren(...[...g.hand].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((x) => {
      const n = cardEl(x, 'button');
      // ช่วงค้าน กดได้เฉพาะ "ไม่ได้จ้ะ" · ในตาตัวเองกดได้เฉพาะใบที่ลงได้
      const nopeNow = canReact && x.kind === 'nope';
      const can = nopeNow || (g.alive && canDraw && usable(x, g));
      n.classList.toggle('can', can);
      n.disabled = !can;
      n.classList.toggle('sel', selected.has(x.id));
      n.setAttribute('aria-pressed', String(selected.has(x.id)));
      n.onclick = () => {
        if (nopeNow) return act('nope');
        if (selected.has(x.id)) selected.delete(x.id);
        else {
          if (!joins(x, g.hand.filter((y) => selected.has(y.id)), g)) selected.clear();
          selected.add(x.id);
        }
        render(last);
      };
      return n;
    }));
    $('hand').scrollLeft = scroll;

    prompt(g, nameOf);
  }

  GAMES.boom = {
    rules: [
      'เริ่มด้วยไพ่คนละ 5 ใบ มีกรรไกรตัดชนวน 1 ใบ ประทัดในกองน้อยกว่าจำนวนคน 1 ลูก',
      'ในตาตัวเองลงไพ่กี่ครั้งก็ได้ แล้วจบตาด้วยการจั่ว 1 ใบ',
      'จั่วโดนประทัด: ถ้ามีกรรไกรจะรอดและได้ซ่อนประทัดกลับเข้ากอง ถ้าไม่มีตกรอบ คนสุดท้ายชนะ',
      'ย่องผ่าน = จบตาไม่ต้องจั่ว · โยนงาน = จบตา คนถัดไปเล่น 2 ตา (ซ้อนได้ 4, 6)',
      'ขอหน่อย = เพื่อนเลือกไพ่ให้คุณ · เขย่ากอง = สับ · ส่องกล้อง = ดู 3 ใบบน',
      'ไม่ได้จ้ะ = ค้านคำสั่งของใครก็ได้ภายใน 6 วินาที ค้านซ้อนได้ แต่ค้านประทัดหรือกรรไกรไม่ได้',
      'การ์ดพิเศษ: ย้อนรอย = สลับทิศ · ล้วงก้นกอง = จั่วใบล่าง · ชี้เป้า = เลือกคนโยนงานใส่',
      'จัดคิว = ดูแล้วเรียง 3 ใบบน · เผ่นเลย = ข้ามทุกตาที่ค้าง · พลิกกอง = สลับใบบนกับใบล่าง',
      'กระดาษเปล่า = ใช้แทนสัตว์ในคู่หรือตอง',
      'ไพ่เหมือนกัน 2 ใบ = หยิบสุ่มจากเพื่อน · 3 ใบ = ขอไพ่ที่ระบุ · ต่างกัน 5 ใบ = เก็บจากกองทิ้ง',
    ],
    mount(stage) {
      stage.innerHTML = STAGE;
      stage.classList.add('boom');
      selected = new Set(); asking = false; peeking = false; notes = [];
      $('deck').onclick = () => { selected = new Set(); act('draw'); };
      $('playBtn').onclick = playSelected;
      $('nopeBtn').onclick = () => act('nope');
      $('passBtn').onclick = () => act('pass');
    },
    render,
    private(p) { notes.push(p); if (last) prompt(last.game, (id) => (last.game.players.find((x) => x.id === id) || {}).name || ''); },
  };
})();
