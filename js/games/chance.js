// Chance and board games: Plinko, Punch a Bunch
import { h, money, dollars, itemCard, clamp, sleep } from '../lib.js';
import { sfx } from '../audio.js';
import { bigButton, confetti } from '../ui.js';

// ---------- Plinko ----------
const SLOTS = [100, 500, 1000, 0, 10000, 0, 1000, 500, 100];

export const plinko = {
  id: 'plinko',
  name: 'Plinko',
  type: 'Chance',
  icon: '🪙',
  blurb: 'Price small prizes to earn chips, then drop them down the board.',
  rules: [
    'Four small prizes show the first digit of their price. Pick the right second digit to earn a chip.',
    'You get one free chip, so you can earn up to 5.',
    'Drop your chips down the peg board into cash slots. Win $1,000 or more to win the game.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ min: 10, max: 99.99, count: 4, distinct: true, distinctBy: 0 });
    let chips = 1;
    let correct = 0;
    let idx = 0;
    let winnings = 0;
    const area = h('div');
    const chipBar = h('div', { class: 'chip-bar' });
    const renderChips = () => {
      chipBar.innerHTML = '';
      chipBar.append(h('span', { class: 'chip-label' }, 'Chips:'));
      for (let i = 0; i < chips; i++) chipBar.append(h('span', { class: 'chip-dot' }));
    };
    renderChips();
    ctx.stage.append(chipBar, area);
    pricePhase();

    function pricePhase() {
      area.innerHTML = '';
      const it = items[idx];
      const p = String(Math.floor(it.price));
      const real = +p[1];
      let decoy;
      do { decoy = ctx.rng.int(0, 9); } while (decoy === real);
      const opts = ctx.rng.shuffle([real, decoy]);
      let locked = false;
      const btns = opts.map((d) =>
        h('button', { type: 'button', class: 'price-choice', onclick: () => pick(d) }, `$${p[0]}${d}`)
      );
      area.append(
        h('div', { class: 'mini-progress center' }, `Prize ${idx + 1} of 4`),
        h('div', { class: 'solo-card' }, itemCard(it, { size: 'medium' })),
        h('p', { class: 'prompt' }, 'Which is the real price (whole dollars)?'),
        h('div', { class: 'choice-row' }, btns)
      );
      async function pick(d) {
        if (locked) return;
        locked = true;
        const ok = d === real;
        btns.forEach((b, i) => {
          if (opts[i] === real) b.classList.add('is-correct');
          else if (opts[i] === d) b.classList.add('is-wrong');
        });
        if (ok) { correct++; chips++; renderChips(); sfx.good(); } else sfx.bad();
        await sleep(1100);
        idx++;
        if (idx < 4) pricePhase();
        else dropPhase();
      }
    }

    function dropPhase() {
      area.innerHTML = '';
      const W = 360, H = 420;
      const cols = 9;
      const rows = 12;
      const colW = W / cols;
      const topY = 50, rowH = (H - 120) / rows;
      const slotTop = topY + rows * rowH + 10;
      const canvas = h('canvas', { class: 'plinko-canvas', width: W * 2, height: H * 2 });
      const g = canvas.getContext('2d');
      g.scale(2, 2);
      let aim = 4;
      let dropping = false;
      let chipPos = null; // {x,y}
      const results = [];
      const total = h('div', { class: 'plinko-total' }, `Winnings: ${dollars(0)}`);
      const dropBtn = bigButton('Drop chip', () => drop(), 'btn-gold');
      const xOf = (c) => colW * (c + 0.5);

      function draw() {
        g.clearRect(0, 0, W, H);
        // board
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#1c1048');
        grad.addColorStop(1, '#2a1660');
        g.fillStyle = grad;
        g.beginPath(); g.roundRect(0, 0, W, H, 16); g.fill();
        // pegs
        g.fillStyle = '#ffe9a8';
        for (let r = 0; r < rows; r++) {
          const off = r % 2 === 0 ? 0 : colW / 2;
          for (let c = 0; c <= cols; c++) {
            const x = c * colW + off;
            if (x < 6 || x > W - 6) continue;
            g.beginPath(); g.arc(x, topY + r * rowH + rowH / 2, 3.2, 0, Math.PI * 2); g.fill();
          }
        }
        // slots
        SLOTS.forEach((v, i) => {
          g.fillStyle = v === 10000 ? '#ffd23f' : v === 0 ? '#3b2a6e' : i % 2 ? '#ff3864' : '#2de2e6';
          g.beginPath(); g.roundRect(i * colW + 2, slotTop, colW - 4, H - slotTop - 6, 6); g.fill();
          g.save();
          g.translate(i * colW + colW / 2, slotTop + (H - slotTop) / 2);
          g.rotate(-Math.PI / 2);
          g.fillStyle = v === 0 ? '#bfb3ff' : '#1a0b3d';
          g.font = '800 13px Nunito, sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(v === 0 ? '$0' : dollars(v), 0, 0);
          g.restore();
        });
        // aim chip
        if (!dropping && chips > 0) {
          drawChip(xOf(aim), 22, true);
        }
        if (chipPos) drawChip(chipPos.x, chipPos.y);
      }
      function drawChip(x, y, ghost) {
        g.save();
        g.globalAlpha = ghost ? 0.9 : 1;
        g.fillStyle = '#e6e6f0';
        g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ff3864'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#ff3864'; g.font = '900 11px Nunito, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + 1);
        g.restore();
      }
      const setAimFromEvent = (e) => {
        if (dropping) return;
        const r = canvas.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        aim = Math.max(0, Math.min(cols - 1, Math.floor(x / colW)));
        draw();
      };
      canvas.addEventListener('pointerdown', setAimFromEvent);
      canvas.addEventListener('pointermove', (e) => { if (e.buttons) setAimFromEvent(e); });

      async function drop() {
        if (dropping || chips <= 0) return;
        dropping = true;
        dropBtn.disabled = true;
        chips--;
        renderChips();
        let c = aim;
        chipPos = { x: xOf(c), y: 22 };
        for (let r = 0; r < rows; r++) {
          const dir = c <= 0 ? 0.5 : c >= cols - 1 ? -0.5 : ctx.rng.chance(0.5) ? 0.5 : -0.5;
          const nc = c + dir;
          const x0 = xOf(c), x1 = xOf(nc);
          const y0 = chipPos.y, y1 = topY + r * rowH + rowH / 2 + (r === rows - 1 ? 20 : 0);
          const frames = 7;
          for (let f = 1; f <= frames; f++) {
            const t = f / frames;
            chipPos = { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 8 };
            draw();
            await sleep(16);
          }
          sfx.clack();
          c = nc;
        }
        const slot = Math.max(0, Math.min(cols - 1, Math.round(c)));
        chipPos = { x: xOf(slot), y: slotTop + 24 };
        draw();
        const val = SLOTS[slot];
        winnings += val;
        results.push(val);
        total.textContent = `Winnings: ${dollars(winnings)}`;
        if (val === 10000) { sfx.win(); confetti(60); } else if (val > 0) sfx.ding(); else sfx.bad();
        await sleep(800);
        chipPos = null;
        dropping = false;
        if (chips > 0) {
          dropBtn.disabled = false;
          draw();
        } else finish();
      }
      draw();
      area.append(
        h('p', { class: 'prompt' }, 'Tap the board to aim, then drop'),
        h('div', { class: 'plinko-wrap' }, canvas),
        total,
        h('div', { class: 'center' }, dropBtn)
      );
    }

    function finish() {
      const won = winnings >= 1000;
      ctx.later(() =>
        ctx.done({
          won,
          skill: correct / 4,
          flair: clamp(winnings / 10000),
          line: `Plinko paid out ${dollars(winnings)}!`,
          reveal: items.map((it) => ({ item: it, text: dollars(Math.floor(it.price)) })),
        }), 700);
    }
  },
};

// ---------- Punch a Bunch ----------
const PUNCH_VALUES = [
  25000, 10000, 10000, 5000, 5000, 5000, 5000,
  ...Array(8).fill(1000), ...Array(10).fill(500), ...Array(10).fill(250), ...Array(15).fill(100),
];

export const punchABunch = {
  id: 'punch-a-bunch',
  name: 'Punch a Bunch',
  type: 'Chance',
  icon: '👊',
  blurb: 'Call higher or lower to earn punches, then punch for cash.',
  rules: [
    'Four prizes are shown with a price. Say whether the real price is higher or lower to earn a punch.',
    'Punch a hole in the 50-hole board to reveal a cash amount.',
    'Keep it, or throw it away and punch again if you have punches left. Keep $1,000 or more to win.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ min: 15, max: 400, count: 4 });
    let punches = 0;
    let correct = 0;
    let idx = 0;
    const area = h('div');
    const bar = h('div', { class: 'chip-bar' });
    const renderBar = () => { bar.innerHTML = ''; bar.append(h('span', { class: 'chip-label' }, `Punches: ${punches}`)); };
    renderBar();
    ctx.stage.append(bar, area);
    pricePhase();

    function pricePhase() {
      area.innerHTML = '';
      const it = items[idx];
      const up = ctx.rng.chance(0.5);
      const factor = up ? ctx.rng.pick([0.7, 0.78, 0.85, 0.9]) : ctx.rng.pick([1.1, 1.15, 1.22, 1.3]);
      const shown = Math.max(1, Math.round(it.price * factor));
      let locked = false;
      area.append(
        h('div', { class: 'mini-progress center' }, `Prize ${idx + 1} of 4`),
        h('div', { class: 'solo-card' }, itemCard(it, { size: 'medium', extra: h('div', { class: 'price-tag' }, dollars(shown)) })),
        h('p', { class: 'prompt' }, `Is the real price higher or lower than ${dollars(shown)}?`),
        h('div', { class: 'choice-row' },
          bigButton('⬆ Higher', () => call(true), 'btn-teal'),
          bigButton('⬇ Lower', () => call(false), 'btn-pink'))
      );
      async function call(saysHigher) {
        if (locked) return;
        locked = true;
        const right = saysHigher === it.price > shown;
        if (right) { correct++; punches++; renderBar(); sfx.good(); } else sfx.bad();
        area.querySelector('.prompt').textContent = `${right ? 'Right!' : 'Sorry.'} It costs ${money(it.price)}.`;
        await sleep(1200);
        idx++;
        if (idx < 4) pricePhase();
        else boardPhase();
      }
    }

    function boardPhase() {
      area.innerHTML = '';
      if (punches === 0) {
        area.append(h('p', { class: 'prompt' }, 'No punches earned this time.'));
        return finish(0);
      }
      const values = ctx.rng.shuffle(PUNCH_VALUES);
      let current = null;
      let busy = false;
      const msg = h('p', { class: 'prompt' }, 'Pick a hole to punch!');
      const actions = h('div', { class: 'choice-row' });
      const holes = values.map((v, i) =>
        h('button', { type: 'button', class: 'punch-hole', onclick: () => punch(i) }, h('span', {}, ''))
      );
      area.append(msg, h('div', { class: 'punch-board' }, holes), actions);

      function punch(i) {
        if (busy || holes[i].classList.contains('punched')) return;
        busy = true;
        punches--;
        renderBar();
        current = values[i];
        holes[i].classList.add('punched');
        holes[i].firstChild.textContent = dollars(current);
        current >= 5000 ? sfx.win() : sfx.pop();
        msg.textContent = `You punched ${dollars(current)}!`;
        actions.innerHTML = '';
        if (punches > 0) {
          actions.append(
            bigButton(`Keep ${dollars(current)}`, () => finish(current), 'btn-gold'),
            bigButton('Throw it back', () => { msg.textContent = `Pick another hole (${punches} left)`; actions.innerHTML = ''; busy = false; holes[i].classList.add('discarded'); }, 'btn-ghost')
          );
        } else {
          msg.textContent = `Last punch: you keep ${dollars(current)}!`;
          finish(current);
        }
      }
    }

    function finish(kept) {
      const won = kept >= 1000;
      ctx.later(() =>
        ctx.done({
          won,
          skill: correct / 4,
          flair: clamp(kept / 10000),
          line: `You kept ${dollars(kept)}.`,
          reveal: items.map((it) => ({ item: it, text: money(it.price) })),
        }), 1300);
    }
  },
};
