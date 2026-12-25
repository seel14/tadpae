'use strict';
// เอฟเฟกต์ตอนโดนแอคชัน: ป้ายกระดาษ เศษกระดาษปลิว จอสั่น และเสียง
const FX = (() => {
  const LOOK = { // [ตัวอักษรใหญ่, คำบรรยาย, สี]
    plus: (e) => [`+${e.n}`, 'จั่วเพิ่ม!', '#e4604e'],
    skip: () => ['⊘', 'โดนข้าม!', '#4a86c5'],
    skipall: () => ['⊘⊘', 'ข้ามทุกคน!', '#2f6299'],
    reverse: () => ['⇄', 'ย้อนทิศ!', '#5aa469'],
    swap: () => ['⇆', 'สลับมือ!', '#7b5ea7'],
    shuffle: () => ['↻', 'เขย่า!', '#c98a0c'],
    dump: (e) => [`−${e.n}`, 'ทิ้งยกสี!', '#5aa469'],
    wild4: () => ['+4?', 'โดน +4!', '#4a3f45'],
    uno: () => ['1', 'เหลือใบเดียว!', '#e4604e'],
    catch: () => ['✋', 'จับได้! +2', '#b23f31'],
    nope: () => ['✖', 'ไม่ได้จ้ะ!', '#8a6a52'],
    attack: (e) => [`×${e.n}`, 'โดนโยนงาน!', '#b23f31'],
    sneak: () => ['👣', 'ย่องผ่าน', '#4a86c5'],
    steal: () => ['🫳', 'โดนฉกไพ่!', '#d9799b'],
    defuse: () => ['✂️', 'ฉับ! รอด', '#5aa469'],
    boom: () => ['💥', 'ปัง!', '#e4604e'],
    win: () => ['🏆', 'ชนะ!', '#f2b632'],
    night: () => ['🌙', 'ราตรีมาเยือน', '#3b3a5c'],
    dawn: () => ['☀️', 'เช้าแล้ว', '#c98a0c'],
    safe: () => ['🕊️', 'ปลอดภัย', '#5aa469'],
    death: () => ['💀', 'ตายแล้ว', '#4a3f45'],
    shot: () => ['🏹', 'โดนยิง!', '#b23f31'],
    wolfwin: () => ['🐺', 'หมาป่าชนะ', '#4a3f45'],
    bomb: () => ['💣', 'ตบกอง!', '#b23f31'],
    clear: () => ['🧹', 'ล้างกอง', '#8a6a52'],
    out: (e) => [e.n === 0 ? '👑' : '🏁', e.title, e.n === 0 ? '#c98a0c' : '#4a86c5'],
    dethrone: () => ['👑', 'คิงตกสวรรค์!', '#4a3f45'],
    tax: (e) => ['🎁', `ส่งส่วย ${e.n} ใบ`, '#7b5ea7'],
  };
  const BIG = ['death', 'wolfwin', 'shot', 'boom', 'win', 'plus', 'catch', 'attack', 'bomb', 'dethrone'];
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let queue = Promise.resolve();
  let waiting = 0;

  const make = (cls, text) => {
    const n = document.createElement('div');
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  function scraps(layer, x, y, count, spread, colors) {
    for (let i = 0; i < count; i++) {
      const s = make('scrap');
      s.style.background = colors[i % colors.length];
      s.style.left = `${x}px`;
      s.style.top = `${y}px`;
      layer.append(s);
      const a = Math.random() * Math.PI * 2;
      const r = spread * (0.35 + Math.random() * 0.65);
      s.animate([
        { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r + 90}px) rotate(${Math.random() * 720 - 360}deg) scale(.6)`, opacity: 0 },
      ], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'forwards' });
    }
  }

  function show(e, you) {
    const [icon, label, color] = LOOK[e.fx](e);
    const mine = e.who === you;
    const layer = make(`fx fx-${e.fx}${mine ? ' mine' : ''}`);
    const badge = make('badge');
    badge.style.backgroundColor = color;
    badge.append(make('icon', icon), make('label', mine && e.fx === 'boom' ? 'คุณโดนระเบิด!' : mine && ['plus', 'skip', 'attack', 'steal', 'wild4', 'death', 'shot'].includes(e.fx) ? `คุณ${label}` : label));
    layer.append(badge);
    document.body.append(layer);
    Music.sfx(e.fx);
    const x = window.innerWidth / 2;
    const y = window.innerHeight * 0.42;
    const big = BIG.includes(e.fx);
    if (!calm()) {
      if (e.fx === 'boom') {
        layer.append(make('flash'));
        scraps(layer, x, y, 80, Math.max(x, y) * 1.2, ['#e4604e', '#f2b632', '#3a2e2a', '#fbf4e4']);
        document.body.classList.add('shake');
        if (mine && navigator.vibrate) navigator.vibrate([200, 80, 300]);
      } else {
        scraps(layer, x, y, big ? 30 : 14, big ? 220 : 140, [color, '#fbf4e4', '#f2b632']);
        if (mine && ['plus', 'catch', 'attack', 'dethrone'].includes(e.fx)) {
          document.body.classList.add('shake');
          if (navigator.vibrate) navigator.vibrate(150);
        }
      }
      // ป้ายพุ่งเข้าหาคนที่โดน
      const to = e.who && !['boom', 'win', 'defuse'].includes(e.fx)
        && (mine ? document.getElementById('hand') : document.querySelector(`.opp[data-pid="${e.who}"], .who[data-pid="${e.who}"]`));
      const box = to && to.getBoundingClientRect();
      const dx = box ? box.left + box.width / 2 - x : 0;
      const dy = box ? box.top + box.height / 2 - y : -40;
      badge.animate([
        { transform: 'translate(-50%,-50%) scale(2.4) rotate(-25deg)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%,-50%) scale(1) rotate(-5deg)', opacity: 1, offset: 0.18 },
        { transform: 'translate(-50%,-50%) scale(1.04) rotate(-3deg)', opacity: 1, offset: 0.7 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.25) rotate(8deg)`, opacity: 0, offset: 1 },
      ], { duration: big ? 1500 : 1100, easing: 'ease-out', fill: 'forwards' });
      if (to) setTimeout(() => { to.classList.add('hit'); setTimeout(() => to.classList.remove('hit'), 500); }, big ? 1200 : 850);
    }
    setTimeout(() => document.body.classList.remove('shake'), 600);
    setTimeout(() => layer.remove(), 1600);
    return new Promise((done) => setTimeout(done, big ? 900 : 650));
  }

  return {
    // เล่นต่อกันทีละอัน ถ้าค้างเยอะเกินจะข้ามเพื่อไม่ให้ตามหลังเกม
    play(events, you) {
      for (const e of events) {
        if (!e.fx || !LOOK[e.fx] || (waiting > 3 && !['boom', 'win'].includes(e.fx))) continue;
        waiting++;
        queue = queue.then(() => { waiting--; return show(e, you); }).catch(() => {});
      }
    },
  };
})();
