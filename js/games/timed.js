// Timed and skill games: Clock Game, Range Game, Cliff Hangers
import { h, money, dollars, itemCard, accuracy, clamp, sleep } from '../lib.js';
import { sfx } from '../audio.js';
import { keypad, countdown, bigButton } from '../ui.js';

export const clockGame = {
  id: 'clock-game',
  name: 'Clock Game',
  type: 'Timed',
  icon: '⏱️',
  blurb: '30 seconds to name the exact price of two prizes.',
  rules: [
    'You have 30 seconds to guess the exact price of two prizes, in whole dollars.',
    'After each guess you hear HIGHER or LOWER.',
    'Hit both prices before the clock runs out and you win.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ store: 'bestbuy', min: 20, max: 600, count: 2, spread: 0.1 });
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
  type: 'Timed',
  icon: '🌡️',
  blurb: 'Stop the $150 window over the real price.',
  rules: [
    'A $150 window slides up a $600 price scale.',
    'Press STOP when you think the prize price is inside the window.',
    'If the price lands inside, you win. The closer to the middle, the more points.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ store: 'bestbuy', min: 120, max: 1600 });
    const price = item.price;
    const SPAN = 600;
    const WIN = 150;
    const offset = ctx.rng.int(60, 540);
    const low = Math.max(0, Math.round((price - offset) / 10) * 10);
    const high = low + SPAN;
    let pos = 0; // window bottom offset in dollars from low
    let raf = 0;
    let stopped = false;
    const speed = 62; // dollars per second

    const scale = h('div', { class: 'range-scale' });

    const windowEl = h('div', { class: 'range-window', style: { height: (WIN / SPAN) * 100 + '%' } },
      h('span', { class: 'range-window-text' }));
    const marker = h('div', { class: 'range-marker', style: { bottom: ((price - low) / SPAN) * 100 + '%' } }, h('span', {}, money(price)));
    const track = h('div', { class: 'range-track' }, windowEl, marker);
    for (let i = 0; i <= 6; i++) {
      track.append(h('div', { class: 'range-label', style: { bottom: (i / 6) * 100 + '%' } }, dollars(low + i * 100)));
    }
    scale.append(track);
    const stopBtn = bigButton('STOP', () => stop(), 'btn-red btn-huge');
    ctx.stage.append(
      h('div', { class: 'range-layout' },
        h('div', { class: 'range-item' }, itemCard(item, { size: 'large' })),
        scale),
      h('div', { class: 'center' }, stopBtn)
    );

    const draw = () => {
      windowEl.style.bottom = (pos / SPAN) * 100 + '%';
      windowEl.firstChild.textContent = `${dollars(low + pos)} – ${dollars(low + pos + WIN)}`;
    };
    let last = performance.now();
    const loop = (t) => {
      if (stopped) return;
      pos = Math.min(SPAN - WIN, pos + ((t - last) / 1000) * speed);
      last = t;
      draw();
      if (pos >= SPAN - WIN) return stop();
      raf = requestAnimationFrame(loop);
    };
    ctx.later(() => { last = performance.now(); raf = requestAnimationFrame(loop); }, 700);
    ctx.cleanup(() => { stopped = true; cancelAnimationFrame(raf); });
    draw();

    function stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      stopBtn.disabled = true;
      const lo = low + pos;
      const hi = lo + WIN;
      const won = price >= lo && price <= hi;
      const center = lo + WIN / 2;
      const dist = Math.abs(center - price);
      marker.classList.add('show');
      won ? sfx.good() : sfx.buzzer();
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? 0.5 + 0.5 * clamp(1 - dist / (WIN / 2)) : 0.4 * clamp(1 - (dist - WIN / 2) / 200),
          flair: dist <= 12 ? 1 : dist <= 30 ? 0.5 : 0,
          line: won ? `${money(price)} was inside your range!` : `The price was ${money(price)}, outside your range.`,
          reveal: [{ item, text: money(price) }],
        }), 1600);
    }
  },
};

export const cliffHangers = {
  id: 'cliff-hangers',
  name: 'Cliff Hangers',
  type: 'Timed',
  icon: '🏔️',
  blurb: 'Don’t let the climber fall off the mountain.',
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
        <polygon points="10,${H} 30,${H - 22} 260,${H - 172} 270,${H - 172} 270,${H} " class="mountain"/>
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
