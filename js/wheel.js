// The Big Wheel: spin once or twice to get as close to $1.00 as you can.
import { h, sleep } from './lib.js';
import { sfx } from './audio.js';
import { bigButton, confetti } from './ui.js';
import { scoreWheel, wheelHint } from './scoring.js';

export const WHEEL = [15, 80, 35, 60, 20, 40, 75, 55, 95, 50, 85, 30, 65, 10, 45, 70, 25, 90, 5, 100];
const SEG_H = 64; // px per segment in the strip
const fmt = (c) => (c === 100 ? '$1.00' : `${c}¢`);

export function playWheel(ctx) {
  const reps = 14;
  const strip = h('div', { class: 'wheel-strip' });
  for (let r = 0; r < reps; r++) {
    WHEEL.forEach((v, i) => {
      strip.append(h('div', {
        class: `wheel-seg ${v === 100 ? 'seg-dollar' : v === 5 || v === 15 ? 'seg-green' : i % 2 ? 'seg-a' : 'seg-b'}`,
      }, fmt(v)));
    });
  }
  const viewport = h('div', { class: 'wheel-viewport' }, strip, h('div', { class: 'wheel-pointer' }, '◀'), h('div', { class: 'wheel-shade' }));
  const spins = [];
  const status = h('p', { class: 'prompt' }, 'Swipe down on the wheel or tap Spin. It has to go all the way around!');
  const totalEl = h('div', { class: 'wheel-total' }, 'Total: 0¢');
  const actions = h('div', { class: 'choice-row' });
  let index = ctx.rng.int(0, WHEEL.length - 1) + WHEEL.length * 2; // segment currently at pointer
  let spinning = false;

  const place = (idx, animate, dur = 0) => {
    const vh = viewport.clientHeight || 320;
    const y = -(idx * SEG_H) + vh / 2 - SEG_H / 2;
    strip.style.transition = animate ? `transform ${dur}ms cubic-bezier(.12,.67,.18,1)` : 'none';
    strip.style.transform = `translateY(${y}px)`;
  };

  ctx.stage.append(
    h('div', { class: 'wheel-layout' }, viewport,
      h('div', { class: 'wheel-side' },
        h('div', { class: 'wheel-rules' },
          h('b', {}, 'Big Wheel'),
          h('span', {}, 'Points = your total in cents. Over $1.00 scores zero.'),
          h('span', {}, '90¢ or more: one Showcase price revealed.'),
          h('span', {}, '70–89¢: a price range for the Showcase.')),
        totalEl)),
    status,
    actions
  );
  requestAnimationFrame(() => place(index, false));

  // swipe-down to spin
  let startY = null;
  viewport.addEventListener('pointerdown', (e) => { startY = e.clientY; });
  viewport.addEventListener('pointerup', (e) => {
    if (startY != null && e.clientY - startY > 30) spin(Math.min(1.5, (e.clientY - startY) / 120));
    startY = null;
  });
  showSpinButton();

  function showSpinButton() {
    actions.innerHTML = '';
    actions.append(bigButton(spins.length ? 'Spin again' : 'Spin the wheel', () => spin(1), 'btn-gold'));
    if (spins.length === 1) actions.append(bigButton(`Stay at ${fmt(spins[0])}`, () => finish(), 'btn-ghost'));
  }

  async function spin(power = 1) {
    if (spinning || spins.length >= 2) return;
    if (spins.length === 1 && spins[0] === 100) return;
    spinning = true;
    actions.innerHTML = '';
    const travel = WHEEL.length + ctx.rng.int(8, 30) + Math.round(power * 6);
    // keep the strip from running off the end
    if (index + travel > WHEEL.length * (reps - 1)) index = (index % WHEEL.length) + WHEEL.length;
    place(index, false);
    await sleep(30);
    index += travel;
    const dur = 3600 + power * 600;
    place(index, true, dur);
    // clicking sound while it slows down
    const t0 = performance.now();
    let lastSeg = -1;
    const clicker = setInterval(() => {
      const t = Math.min(1, (performance.now() - t0) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const seg = Math.floor(eased * travel);
      if (seg !== lastSeg) { lastSeg = seg; sfx.tick(); }
      if (t >= 1) clearInterval(clicker);
    }, 30);
    await sleep(dur + 150);
    clearInterval(clicker);
    const val = WHEEL[index % WHEEL.length];
    spins.push(val);
    const total = spins.reduce((a, b) => a + b, 0);
    totalEl.textContent = `Total: ${total > 100 ? `${total}¢ (over!)` : fmt(total)}`;
    spinning = false;
    if (total === 100) {
      sfx.win();
      confetti(140);
      status.textContent = 'A DOLLAR! Perfect spin!';
      return finish();
    }
    if (total > 100) {
      sfx.buzzer();
      status.textContent = `Over $1.00. Ouch!`;
      return finish();
    }
    sfx.ding();
    if (spins.length === 1) {
      status.textContent = `You landed on ${fmt(val)}. Stay, or spin again and try not to go over?`;
      showSpinButton();
    } else {
      status.textContent = `${fmt(total)} total!`;
      finish();
    }
  }

  function finish() {
    actions.innerHTML = '';
    const total = spins.reduce((a, b) => a + b, 0);
    const points = scoreWheel(total);
    setTimeout(() => ctx.done({ cents: total, points, hint: wheelHint(total), spins }), 1500);
  }
}
