'use strict';
// เพลงพื้นหลังแต่งเอง สังเคราะห์สดด้วย Web Audio (ไม่มีไฟล์เสียง ไม่ติดลิขสิทธิ์)
const Music = (() => {
  // ตัวเลข = ครึ่งเสียงนับจาก C4, null = พัก, หนึ่งช่อง = เขบ็ตหนึ่งชั้น
  const _ = null;
  const TRACKS = {
    calm: { // หน้าแรกและตัดแปะ: สดใส สบาย ๆ
      bpm: 96, wave: 'triangle', hold: 0.34,
      lead: [4, _, 7, 9, 7, _, 4, _, 2, _, 4, 7, 4, _, _, _, 0, _, 4, 7, 9, _, 12, _, 11, 9, 7, _, 2, _, _, _,
             9, _, 12, 9, 7, _, 4, _, 5, _, 9, 7, 4, _, _, _, 2, _, 5, 9, 7, _, 4, 2, 0, _, 4, _, 0, _, _, _],
      bass: [-24, -17, -27, -20, -19, -12, -17, -10, -15, -20, -19, -24, -22, -17, -24, -24],
    },
    boom: { // ประทัดซ่อน: ย่องเบา ๆ ลุ้น ๆ
      bpm: 108, wave: 'square', hold: 0.13,
      lead: [9, _, 12, _, 16, _, 15, 16, _, _, 12, _, 9, _, _, _, 14, _, 17, _, 21, _, 20, 21, _, _, 17, _, 14, _, _, _,
             9, _, 12, _, 16, _, 21, _, 19, _, 16, _, 12, _, _, _, 11, _, 14, _, 16, 15, 14, 11, 9, _, _, 4, 9, _, _, _],
      bass: [-15, -8, -15, -8, -10, -3, -10, -3, -15, -8, -19, -12, -20, -13, -15, -15],
    },
  };
  let ctx = null, out = null, timer = null, step = 0, nextAt = 0, name = 'calm';
  let on = true;
  try { on = localStorage.getItem('tp-music') !== 'off'; } catch { /* เก็บค่าไม่ได้ก็เล่นตามปกติ */ }

  function note(semi, at, len, wave, vol) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.value = 261.63 * 2 ** (semi / 12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + len + 0.02);
  }
  function tick() {
    const t = TRACKS[name];
    const eighth = 30 / t.bpm;
    nextAt = Math.max(nextAt, ctx.currentTime + 0.05);
    while (nextAt < ctx.currentTime + 0.4) {
      const i = step % t.lead.length;
      if (t.lead[i] !== null) note(t.lead[i], nextAt, t.hold * (t.wave === 'square' ? 1 : 1.4), t.wave, t.wave === 'square' ? 0.1 : 0.35);
      if (i % 4 === 0) note(t.bass[(i / 4) % t.bass.length], nextAt, eighth * 3.2, 'sine', 0.4);
      step++;
      nextAt += eighth;
    }
  }
  function sync() {
    const play = on && ctx && !document.hidden;
    if (play) {
      ctx.resume();
      if (!timer) { tick(); timer = setInterval(tick, 120); }
    } else {
      clearInterval(timer);
      timer = null;
      if (ctx) ctx.suspend();
    }
    document.querySelectorAll('.musicBtn').forEach((b) => {
      b.textContent = on ? '🔊' : '🔇';
      b.setAttribute('aria-label', on ? 'ปิดเพลง' : 'เปิดเพลง');
      b.setAttribute('aria-pressed', String(on));
    });
  }
  // เบราว์เซอร์ให้เสียงดังได้หลังผู้ใช้แตะหน้าจอแล้วเท่านั้น
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !on) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0.18;
      out.connect(ctx.destination);
    }
    if (ctx.state !== 'running' || !timer) sync();
  }
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('click', unlock);
  document.addEventListener('visibilitychange', sync);

  return {
    toggle() {
      on = !on;
      try { localStorage.setItem('tp-music', on ? 'on' : 'off'); } catch { /* ไม่เป็นไร */ }
      if (on) unlock();
      sync();
    },
    track(gameId) {
      const next = TRACKS[gameId] ? gameId : 'calm';
      if (next !== name) { name = next; step = 0; }
    },
    init() {
      document.querySelectorAll('.musicBtn').forEach((b) => { b.onclick = () => this.toggle(); });
      sync();
    },
    status: () => ({ on, track: name, state: ctx ? ctx.state : 'none', step }),
  };
})();
