// Timed and skill games: Clock Game, Range Game, Cliff Hangers
import { h, money, dollars, itemCard, accuracy, clamp, sleep, noFreeNine } from '../lib.js';
import { sfx } from '../audio.js';
import { keypad, countdown, bigButton } from '../ui.js';

export const clockGame = {
  id: 'clock-game',
  name: 'Clock Game',
  type: 'Timed',
  icon: '⏱️',
  blurb: '30 seconds to name the exact price of two prizes.',
  goal: 'Name both prices before the 30 seconds run out',
  flairInfo: 'First guess within 10% of the price: 5 points per prize',
  rules: [
    'You have 30 seconds to guess the exact price of two prizes, in whole dollars.',
    'After each guess you hear HIGHER or LOWER.',
    'Hit both prices before the clock runs out and you win.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ store: 'bestbuy', min: 20, max: 600, count: 2, spread: 0.1, filter: noFreeNine });
    let idx = 0;
    let found = 0;
    let firstClose = 0;
    let guessesOnItem = 0;
    let lastGuess = null;
    let over = false;

    const clock = h('div', { class: 'clock-face' }, '30');
    const hint = h('div', { class: 'hint-bubble' }, 'Start guessing!');
    const cardWrap = h('div', { class: 'solo-card' });
    const progress = h('div', { class: 'mini-progress' });
    const kp = keypad({ maxLen: 4, onEnter: (v) => guess(v), enterLabel: 'Guess' });
    ctx.cleanup(() => kp.destroy());

    const showItem = () => {
      cardWrap.innerHTML = '';
      cardWrap.append(itemCard(items[idx], { size: 'large' }));
      progress.textContent = `Prize ${idx + 1} of 2`;
      guessesOnItem = 0;
      lastGuess = null;
    };
    showItem();
    ctx.stage.append(h('div', { class: 'clock-row' }, clock, h('div', {}, progress, hint)), cardWrap, kp.el);

    const timer = countdown(30, {
      onTick: (left) => { clock.textContent = Math.ceil(left); clock.classList.toggle('urgent', left <= 5); },
      onEnd: () => finish(0),
    });
    ctx.cleanup(() => timer.stop());

    function guess(v) {
      if (over) return;
      const target = Math.floor(items[idx].price);
      guessesOnItem++;
      lastGuess = v;
      if (guessesOnItem === 1 && Math.abs(v - target) / target <= 0.1) firstClose++;
      kp.clear();
      if (v === target) {
        sfx.ding();
        found++;
        hint.textContent = `${dollars(v)}. That's it!`;
        hint.className = 'hint-bubble good';
        if (idx === 1) {
          finish(timer.stop());
          return;
        }
        idx++;
        setTimeout(() => { if (!over) { showItem(); hint.textContent = 'Next prize!'; hint.className = 'hint-bubble'; } }, 500);
      } else {
        sfx.clack();
        hint.textContent = v < target ? `${dollars(v)}: HIGHER ⬆` : `${dollars(v)}: LOWER ⬇`;
        hint.className = `hint-bubble ${v < target ? 'up' : 'down'}`;
      }
    }

    function finish(left) {
      if (over) return;
      over = true;
      kp.disable();
      if (found < 2) sfx.buzzer();
      const won = found === 2;
      const cur = items[Math.min(idx, 1)];
      const partial = found * 0.35 + (lastGuess != null && !won ? 0.3 * accuracy(lastGuess, Math.floor(cur.price), 0.02, 0.5) : 0);
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? clamp(0.4 + left / 15) : clamp(partial),
          flair: firstClose / 2,
          line: won ? `Both prices with ${left.toFixed(1)} seconds to spare!` : `Time's up! You got ${found} of 2.`,
          reveal: items.map((it) => ({ item: it, text: dollars(Math.floor(it.price)) })),
        }), 900);
    }
  },
};

export const rangeGame = {
  id: 'range-game',
  name: 'Range Game',
  type: 'Skill',
  icon: '🌡️',
  blurb: 'Set a small price window over the real price.',
  goal: 'Real price inside your window',
  flairInfo: 'Price lands in the middle 30% of your window',
  rules: [
    'The scale shows a price range. Your window is about 5% of the price, rounded to the nearest $10 or $100.',
    'Drag the window on the scale, or nudge it with the arrows, to where you think the price is.',
    'Lock it in. If the price is inside, you win. The closer to the middle, the more points.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ store: 'bestbuy', min: 60, max: 5000 });
    const price = item.price;
    // Window size comes from the middle of the scale (not the exact price),
    // so it doesn't give the answer away.
    const mid = price * (0.82 + ctx.rng.next() * 0.36);
    const unit = mid >= 2000 ? 100 : 10;
    const WIN = Math.max(unit, Math.round((mid * 0.05) / unit) * unit);
    const span = Math.max(WIN * 10, Math.round((mid * 0.9) / (unit * 5)) * unit * 5);
    let low = Math.max(0, Math.round((mid - span / 2) / unit) * unit);
    if (price < low + WIN) low = Math.max(0, Math.floor((price - WIN) / unit) * unit);
    if (price > low + span - WIN) low = Math.ceil((price - span + WIN) / unit) * unit;
    const high = low + span;
    let bottom = Math.round((span / 2 - WIN / 2) / unit) * unit; // window bottom, dollars above `low`
    let locked = false;

    const windowEl = h('div', { class: 'range-window', style: { height: (WIN / span) * 100 + '%' } });
    const marker = h('div', { class: 'range-marker', style: { bottom: ((price - low) / span) * 100 + '%' } }, h('span', {}, money(price)));
    const track = h('div', { class: 'range-track' }, windowEl, marker);
    for (let i = 0; i <= 5; i++) {
      track.append(h('div', { class: 'range-label', style: { bottom: (i / 5) * 100 + '%' } }, dollars(low + (span * i) / 5)));
    }
    const readout = h('div', { class: 'range-readout' });
    const sizeNote = h('div', { class: 'range-size' }, `Window size: ${dollars(WIN)}`);
    const draw = () => {
      windowEl.style.bottom = (bottom / span) * 100 + '%';
      readout.textContent = `${dollars(low + bottom)} – ${dollars(low + bottom + WIN)}`;
    };
    const setBottom = (v) => {
      bottom = Math.max(0, Math.min(span - WIN, Math.round(v / unit) * unit));
      draw();
    };
    // drag anywhere on the track to move the window's center there
    const fromPointer = (e) => {
      const r = track.getBoundingClientRect();
      const frac = 1 - (e.clientY - r.top) / r.height;
      setBottom(frac * span - WIN / 2);
    };
    let dragging = false;
    track.addEventListener('pointerdown', (e) => { if (locked) return; dragging = true; track.setPointerCapture(e.pointerId); fromPointer(e); sfx.tick(); });
    track.addEventListener('pointermove', (e) => { if (dragging && !locked) fromPointer(e); });
    track.addEventListener('pointerup', () => { dragging = false; });
    const nudge = (dir) => { if (!locked) { setBottom(bottom + dir * unit); sfx.tick(); } };
    const lockBtn = bigButton('Lock it in', () => lock(), 'btn-gold btn-huge');
    ctx.stage.append(
      h('div', { class: 'range-layout' },
        h('div', { class: 'range-item' },
          itemCard(item, { size: 'medium' }),
          h('div', { class: 'range-panel' },
            h('small', {}, 'Your window'),
            readout,
            sizeNote,
            h('div', { class: 'nudge-row' },
              h('button', { type: 'button', class: 'nudge', 'aria-label': `Move window down ${dollars(unit)}`, onclick: () => nudge(-1) }, '▼'),
              h('button', { type: 'button', class: 'nudge', 'aria-label': `Move window up ${dollars(unit)}`, onclick: () => nudge(1) }, '▲')),
            h('small', {}, `Arrows move ${dollars(unit)}`))),
        h('div', { class: 'range-scale' }, track)),
      h('p', { class: 'prompt' }, 'Drag the window on the scale to where you think the price is'),
      h('div', { class: 'center' }, lockBtn)
    );
    draw();

    function lock() {
      if (locked) return;
      locked = true;
      lockBtn.disabled = true;
      const lo = low + bottom;
      const hi = lo + WIN;
      const won = price >= lo && price <= hi;
      const center = lo + WIN / 2;
      const dist = Math.abs(center - price);
      marker.classList.add('show');
      windowEl.classList.add(won ? 'hit' : 'miss');
      won ? sfx.good() : sfx.buzzer();
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? 0.5 + 0.5 * clamp(1 - dist / (WIN / 2)) : 0.4 * clamp(1 - (dist - WIN / 2) / (span * 0.25)),
          flair: won && dist <= WIN * 0.15 ? 1 : 0,
          line: won ? `${money(price)} was inside your ${dollars(lo)}–${dollars(hi)} window!` : `The price was ${money(price)}, outside your ${dollars(lo)}–${dollars(hi)} window.`,
          reveal: [{ item, text: money(price) }],
        }), 1700);
    }
  },
};

export const cliffHangers = {
  id: 'cliff-hangers',
  name: 'Cliff Hangers',
  type: 'Timed',
  icon: '🏔️',
  blurb: 'Don’t let the climber fall off the mountain.',
  goal: 'Use 25 steps or fewer',
  flairInfo: 'Exact guesses: about 3 points each',
  rules: [
    'Guess the price of three small prizes, in whole dollars.',
    'The climber moves up one step for every dollar you are off.',
    'If the climber goes past 25 steps, he falls off the cliff. Stay on the mountain to win.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ min: 3, max: 45, count: 3, spread: 0.15 }).sort((a, b) => a.price - b.price);
    let idx = 0;
    let steps = 0;
    let exact = 0;
    let busy = false;

    // Mountain drawing: 25 steps along the slope
    const W = 320, H = 200;
    const pt = (s) => {
      const t = Math.min(s, 25) / 25;
      return { x: 30 + t * 230, y: H - 22 - t * 150 };
    };
    let stepsSvg = '';
    for (let s = 0; s <= 25; s += 5) {
      const p = pt(s);
      stepsSvg += `<text x="${p.x - 12}" y="${p.y + 18}" class="cliff-num">${s}</text>`;
    }
    const svg = h('div', {
      class: 'cliff-wrap',
      html: `<svg viewBox="0 0 ${W} ${H}" class="cliff-svg">
        <defs>
          <linearGradient id="rock" x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0" stop-color="#9d82ec"/><stop offset="0.35" stop-color="#6b4bc2"/>
            <stop offset="0.7" stop-color="#4a2f96"/><stop offset="1" stop-color="#2a1866"/>
          </linearGradient>
          <linearGradient id="face" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#2a1866"/><stop offset="1" stop-color="#160b3e"/>
          </linearGradient>
          <pattern id="grain" width="7" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-33)">
            <rect width="7" height="1" fill="rgba(255,255,255,0.05)"/>
          </pattern>
        </defs>
        <polygon points="16,${H} 36,${H - 18} 266,${H - 168} 276,${H - 168} 276,${H}" fill="rgba(0,0,0,0.35)"/>
        <polygon points="10,${H} 30,${H - 22} 260,${H - 172} 270,${H - 172} 270,${H} " class="mountain"/>
        <polygon points="10,${H} 30,${H - 22} 260,${H - 172} 270,${H - 172} 270,${H} " fill="url(#grain)"/>
        <polygon points="262,${H - 172} 270,${H - 172} 270,${H} 262,${H}" fill="url(#face)"/>
        <polyline points="10,${H} 30,${H - 22} 260,${H - 172} 270,${H - 172}" fill="none" stroke="#e8dcff" stroke-width="1.6" stroke-linejoin="round" opacity="0.8"/>
        <polyline points="30,${H - 22} 260,${H - 172}" class="trail"/>
        ${stepsSvg}
        <line x1="270" y1="${H - 172}" x2="270" y2="${H}" class="cliff-edge"/>
      </svg>`,
    });
    const climber = h('div', { class: 'climber' }, '🧗');
    svg.append(climber);
    const placeClimber = (s, fall = false) => {
      const p = pt(s);
      climber.style.left = (p.x / W) * 100 + '%';
      climber.style.top = ((p.y - 26) / H) * 100 + '%';
      climber.classList.toggle('falling', fall);
    };
    placeClimber(0);

    const cardWrap = h('div', { class: 'solo-card' });
    const status = h('p', { class: 'prompt' });
    const stepsLabel = h('div', { class: 'steps-label' });
    const kp = keypad({ maxLen: 3, onEnter: (v) => guess(v), enterLabel: 'Guess' });
    ctx.cleanup(() => kp.destroy());
    const show = () => {
      cardWrap.innerHTML = '';
      cardWrap.append(itemCard(items[idx], { size: 'row' }));
      status.textContent = `Prize ${idx + 1} of 3: what does it cost?`;
      stepsLabel.textContent = `Steps used: ${steps} of 25`;
    };
    show();
    ctx.stage.append(svg, stepsLabel, cardWrap, status, kp.el);

    async function guess(v) {
      if (busy) return;
      busy = true;
      kp.disable();
      const target = Math.floor(items[idx].price);
      const off = Math.abs(v - target);
      if (off === 0) exact++;
      status.textContent = `You said ${dollars(v)}. It's ${dollars(target)}: ${off === 0 ? 'perfect!' : `${off} step${off === 1 ? '' : 's'}.`}`;
      off === 0 ? sfx.good() : null;
      const startSteps = steps;
      for (let s = 1; s <= off; s++) {
        steps = startSteps + s;
        placeClimber(steps);
        stepsLabel.textContent = `Steps used: ${steps} of 25`;
        sfx.tick();
        await sleep(Math.max(40, 160 - off * 3));
        if (steps > 25) break;
      }
      if (steps > 25) {
        placeClimber(26, true);
        sfx.lose();
        return finish(false);
      }
      await sleep(900);
      idx++;
      kp.clear();
      if (idx >= 3) return finish(true);
      kp.disable(false);
      show();
      busy = false;
    }

    function finish(won) {
      if (won) sfx.win();
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? clamp(1 - steps / 25) : 0,
          flair: exact / 3,
          line: won ? `Safe at ${steps} steps. The climber made it!` : 'Over the edge! Yodel-ay-hee-hooo…',
          reveal: items.map((it) => ({ item: it, text: dollars(Math.floor(it.price)) })),
        }), 1500);
    }
  },
};
