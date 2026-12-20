// Original sound effects made with the Web Audio API (no recorded audio).
import { getSettings } from './storage.js';

let ctx = null;
function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'square', vol = 0.08, slide = null } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const on = () => getSettings().sound;

export const sfx = {
  tap() { if (on()) tone(660, 0, 0.06, { type: 'triangle', vol: 0.05 }); },
  tick() { if (on()) tone(1200, 0, 0.03, { type: 'square', vol: 0.025 }); },
  clack() { if (on()) tone(300, 0, 0.04, { type: 'square', vol: 0.04 }); },
  good() { if (on()) { tone(784, 0, 0.12, { type: 'triangle' }); tone(1047, 0.1, 0.2, { type: 'triangle' }); } },
  bad() { if (on()) { tone(220, 0, 0.25, { type: 'sawtooth', vol: 0.06, slide: 140 }); } },
  buzzer() { if (on()) { tone(140, 0, 0.6, { type: 'sawtooth', vol: 0.07 }); tone(147, 0, 0.6, { type: 'square', vol: 0.04 }); } },
  win() {
    if (!on()) return;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.18, { type: 'square', vol: 0.06 }));
    tone(1319, 0.7, 0.5, { type: 'triangle', vol: 0.08 });
  },
  lose() {
    if (!on()) return;
    [392, 370, 349, 262].forEach((f, i) => tone(f, i * 0.28, i === 3 ? 0.7 : 0.3, { type: 'triangle', vol: 0.08 }));
  },
  ding() { if (on()) { tone(1568, 0, 0.5, { type: 'sine', vol: 0.09 }); tone(2093, 0.02, 0.4, { type: 'sine', vol: 0.05 }); } },
  pop() { if (on()) tone(500, 0, 0.08, { type: 'sine', vol: 0.08, slide: 900 }); },
  fanfare() {
    if (!on()) return;
    const n = [523, 523, 523, 698, 880, 784, 698, 1047];
    n.forEach((f, i) => tone(f, i * 0.13, 0.2, { type: 'square', vol: 0.055 }));
  },
};
