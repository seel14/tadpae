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
    wolf: { // หมู่บ้านหมาป่า: ช้า เงียบ ชวนระแวง
      bpm: 66, wave: 'triangle', hold: 0.5,
      lead: [-3, _, _, 4, _, _, 0, _, -1, _, _, _, _, _, _, _, 2, _, _, 5, _, _, 4, _, -3, _, _, _, _, _, _, _],
      bass: [-27, -27, -28, -28, -31, -31, -32, -27],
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

  // เสียงเอฟเฟกต์: [ความถี่เริ่ม, ความถี่จบ, หน่วง, ยาว, คลื่น]
  const SFX = {
    plus: [[300, 600, 0, .12, 'square'], [400, 800, .12, .12, 'square'], [500, 1000, .24, .16, 'square']],
    skip: [[500, 120, 0, .3, 'sawtooth']], sneak: [[700, 900, 0, .07, 'sine'], [600, 800, .12, .07, 'sine'], [500, 700, .24, .07, 'sine']],
    reverse: [[300, 900, 0, .2, 'triangle'], [900, 300, .2, .2, 'triangle']], skipall: [[500, 120, 0, .2, 'sawtooth'], [500, 120, .15, .25, 'sawtooth']],
    swap: [[400, 1200, 0, .3, 'sine'], [1200, 400, .1, .3, 'sine']], shuffle: [[200, 500, 0, .08, 'square'], [500, 200, .08, .08, 'square'], [200, 500, .16, .08, 'square'], [500, 200, .24, .08, 'square']],
    nope: [[180, 90, 0, .25, 'square']], attack: [[200, 700, 0, .15, 'sawtooth'], [700, 200, .15, .2, 'sawtooth']],
    steal: [[900, 500, 0, .18, 'triangle']], dump: [[900, 200, 0, .4, 'triangle']], wild4: [[150, 600, 0, .4, 'sawtooth']],
    defuse: [[1500, 1500, 0, .05, 'square'], [1900, 1900, .09, .05, 'square'], [523, 784, .2, .25, 'triangle']],
    uno: [[660, 660, 0, .12, 'square'], [880, 880, .14, .25, 'square']], catch: [[880, 440, 0, .15, 'square'], [440, 220, .15, .25, 'square']],
    win: [[523, 523, 0, .15, 'triangle'], [659, 659, .15, .15, 'triangle'], [784, 784, .3, .15, 'triangle'], [1047, 1047, .45, .4, 'triangle']],
    boom: [[160, 30, 0, .7, 'sawtooth'], [90, 25, .02, .8, 'square']],
    bomb: [[250, 50, 0, .4, 'square'], [500, 100, .05, .3, 'sawtooth']], clear: [[700, 300, 0, .15, 'sine']],
    out: [[523, 523, 0, .12, 'triangle'], [784, 784, .12, .25, 'triangle']], dethrone: [[400, 100, 0, .5, 'sawtooth'], [300, 70, .2, .6, 'square']],
    tax: [[600, 900, 0, .15, 'triangle']],
    night: [[440, 220, 0, .6, 'sine']], dawn: [[440, 880, 0, .4, 'triangle']], safe: [[660, 990, 0, .25, 'sine']],
    death: [[220, 110, 0, .5, 'triangle'], [165, 80, .25, .6, 'triangle']], shot: [[900, 60, 0, .25, 'square']],
    wolfwin: [[300, 600, 0, .5, 'sawtooth'], [600, 250, .5, .8, 'sawtooth']],
  };
  function sfx(kind) {
    if (!on || !ctx || ctx.state !== 'running' || !SFX[kind]) return;
    const now = ctx.currentTime;
    for (const [from, to, delay, len, wave] of SFX[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(from, now + delay);
      o.frequency.exponentialRampToValueAtTime(to, now + delay + len);
      g.gain.setValueAtTime(0.6, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + len);
      o.connect(g).connect(out);
      o.start(now + delay);
      o.stop(now + delay + len + 0.02);
    }
    if (kind === 'boom') { // เสียงระเบิดแตกกระจาย
      const n = ctx.createBufferSource();
      n.buffer = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
      const d = n.buffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      n.connect(out);
      n.start(now);
    }
  }

  return {
    sfx,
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
