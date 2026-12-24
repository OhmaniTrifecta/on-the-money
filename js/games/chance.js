// Chance and board games: Plinko, Punch a Bunch
import { h, money, dollars, itemCard, clamp, sleep, fakePrice } from '../lib.js';
import { sfx } from '../audio.js';
import { bigButton, confetti } from '../ui.js';
import { buildBoardLayer, buildGlassLayer, drawChip as paintChip, drawSlotGlow } from '../render/plinkoArt.js';

// ---------- Plinko ----------
const SLOTS = [100, 500, 1000, 0, 10000, 0, 1000, 500, 100];

// Board geometry (canvas units)
const W = 360, H = 450, COLS = 9, COL_W = W / COLS, ROWS = 12, TOP_Y = 58, ROW_H = 26;
const SLOT_TOP = TOP_Y + ROWS * ROW_H - 4;
const CHIP_R = 10, PEG_R = 3.5, FLOOR = H - 8;
const GRAVITY = 1500;      // px/s²
const TIME_SCALE = 0.75;   // play the drop at 75% speed
const PEG_BOUNCE = 0.45, WALL_BOUNCE = 0.4;

function buildPegs() {
  const pegs = [];
  for (let r = 0; r < ROWS; r++) {
    const y = TOP_Y + r * ROW_H;
    if (r % 2 === 0) for (let c = 1; c < COLS; c++) pegs.push({ x: c * COL_W, y });
    else for (let c = 0; c < COLS; c++) pegs.push({ x: c * COL_W + COL_W / 2, y });
  }
  return pegs;
}
const PEGS = buildPegs();

export const plinko = {
  id: 'plinko',
  name: 'Plinko',
  type: 'Chance',
  icon: '🪙',
  blurb: 'Price small prizes to earn chips, then drop them down the board.',
  goal: 'Win $1,000 or more in the slots',
  flairInfo: 'Big winnings: $1,000 per point, so $10,000 or more is full flair',
  rules: [
    'Four small prizes, each with two possible prices. Pick the real one to earn a chip.',
    'You start with one free chip, so you can have up to 5.',
    'Aim anywhere along the top and drop. The chip bounces off the pegs into a cash slot.',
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
      const whole = Math.floor(it.price);
      const tens = Math.floor(whole / 10);
      let dt;
      do { dt = tens + ctx.rng.pick([-2, -1, 1, 2]); } while (dt < 1 || dt > 9);
      const decoy = Math.round((dt * 10 + (whole % 10) + (it.price - whole)) * 100) / 100;
      const opts = ctx.rng.shuffle([it.price, decoy]);
      let locked = false;
      const btns = opts.map((p) =>
        h('button', { type: 'button', class: 'price-choice', onclick: () => pick(p) }, money(p))
      );
      area.append(
        h('div', { class: 'mini-progress center' }, `Prize ${idx + 1} of 4`),
        h('div', { class: 'solo-card' }, itemCard(it, { size: 'medium' })),
        h('p', { class: 'prompt' }, 'Which is the real price?'),
        h('div', { class: 'choice-row' }, btns)
      );
      async function pick(p) {
        if (locked) return;
        locked = true;
        const ok = p === it.price;
        btns.forEach((b, i) => {
          if (opts[i] === it.price) b.classList.add('is-correct');
          else if (opts[i] === p) b.classList.add('is-wrong');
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
      // Render at full screen resolution; drop it (not effects) if a phone struggles.
      let k = Math.min(3, Math.max(1.5, (window.devicePixelRatio || 1) * 1.05));
      const canvas = h('canvas', { class: 'plinko-canvas', width: W * k, height: H * k });
      const g = canvas.getContext('2d');
      const geo = { W, H, COLS, COL_W, SLOT_TOP, FLOOR, PEG_R, PEGS, SLOTS, dollars };
      let boardLayer = buildBoardLayer(geo, k);
      let glassLayer = buildGlassLayer(W, H, k);
      const setRes = (nk) => {
        k = nk;
        canvas.width = W * k; canvas.height = H * k;
        boardLayer = buildBoardLayer(geo, k);
        glassLayer = buildGlassLayer(W, H, k);
      };
      let chipAngle = 0;     // rendering only: how far the chip has rolled
      let landGlow = null;   // { slot, t0 } for a slot that just paid
      let slowFrames = 0;
      let aimX = W / 2;
      let chip = null; // { x, y, vx, vy }
      let dropping = false;
      let raf = 0;
      const total = h('div', { class: 'plinko-total' }, `Winnings: ${dollars(0)}`);
      const dropBtn = bigButton('Drop chip', () => drop(), 'btn-gold');
      ctx.cleanup(() => cancelAnimationFrame(raf));

      function draw() {
        g.setTransform(k, 0, 0, k, 0, 0);
        g.drawImage(boardLayer, 0, 0, W, H);
        // the jackpot slot always glows a little; a slot that just paid flares
        const jackpot = SLOTS.indexOf(10000);
        drawSlotGlow(g, geo, jackpot, 0.55 + 0.15 * Math.sin(performance.now() / 400));
        if (landGlow) {
          const t = (performance.now() - landGlow.t0) / 900;
          if (t < 1) drawSlotGlow(g, geo, landGlow.slot, (1 - t) * (SLOTS[landGlow.slot] ? 1.4 : 0.5));
        }
        if (!dropping && chips > 0) {
          g.strokeStyle = 'rgba(255,255,255,0.22)'; g.setLineDash([4, 6]); g.lineWidth = 1;
          g.beginPath(); g.moveTo(aimX, 34); g.lineTo(aimX, TOP_Y - 8); g.stroke(); g.setLineDash([]);
          paintChip(g, aimX, 22, CHIP_R, 0, { ghost: true });
        }
        if (chip) paintChip(g, chip.x, chip.y, CHIP_R, chipAngle);
        g.drawImage(glassLayer, 0, 0, W, H);
      }
      const setAim = (e) => {
        if (dropping) return;
        const r = canvas.getBoundingClientRect();
        aimX = Math.max(CHIP_R + 2, Math.min(W - CHIP_R - 2, ((e.clientX - r.left) / r.width) * W));
        draw();
      };
      let idle = 0;
      const idleLoop = () => { if (!dropping) draw(); idle = requestAnimationFrame(idleLoop); };
      idle = requestAnimationFrame(idleLoop);
      ctx.cleanup(() => cancelAnimationFrame(idle));
      canvas.addEventListener('pointerdown', setAim);
      canvas.addEventListener('pointermove', (e) => { if (e.buttons) setAim(e); });

      // One physics step: gravity, then collisions with pegs, walls, dividers and floor.
      let lastHit = 0;
      function step(dt, now) {
        chip.vy += GRAVITY * dt;
        chip.x += chip.vx * dt;
        chip.y += chip.vy * dt;
        // pegs
        for (const p of PEGS) {
          const dx = chip.x - p.x, dy = chip.y - p.y;
          const d = Math.hypot(dx, dy);
          const minD = CHIP_R + PEG_R;
          if (d < minD && d > 0) {
            const nx = dx / d, ny = dy / d;
            chip.x = p.x + nx * minD;
            chip.y = p.y + ny * minD;
            const vn = chip.vx * nx + chip.vy * ny;
            if (vn < 0) {
              chip.vx -= (1 + PEG_BOUNCE) * vn * nx;
              chip.vy -= (1 + PEG_BOUNCE) * vn * ny;
              // a hair of randomness so a chip can't balance on top of a peg
              const tx = -ny, ty = nx;
              const kick = (ctx.rng.next() - 0.5) * 60 + (Math.abs(nx) < 0.12 ? (ctx.rng.chance(0.5) ? 70 : -70) : 0);
              chip.vx += tx * kick; chip.vy += ty * kick;
              if (now - lastHit > 55) { sfx.clack(); lastHit = now; }
            }
          }
        }
        // side walls
        if (chip.x < CHIP_R) { chip.x = CHIP_R; chip.vx = Math.abs(chip.vx) * WALL_BOUNCE; }
        if (chip.x > W - CHIP_R) { chip.x = W - CHIP_R; chip.vx = -Math.abs(chip.vx) * WALL_BOUNCE; }
        // slot dividers (thin vertical walls)
        if (chip.y > SLOT_TOP - CHIP_R) {
          for (let i = 1; i < COLS; i++) {
            const wx = i * COL_W;
            const dx = chip.x - wx;
            if (Math.abs(dx) < CHIP_R + 1.5) {
              if (chip.y < SLOT_TOP) {
                // landing on top of a divider: treat its tip like a peg
                const tip = { x: wx, y: SLOT_TOP };
                const ddx = chip.x - tip.x, ddy = chip.y - tip.y, dd = Math.hypot(ddx, ddy) || 1;
                if (dd < CHIP_R + 2) {
                  const nx = ddx / dd, ny = ddy / dd;
                  chip.x = tip.x + nx * (CHIP_R + 2); chip.y = tip.y + ny * (CHIP_R + 2);
                  const vn = chip.vx * nx + chip.vy * ny;
                  if (vn < 0) { chip.vx -= 1.4 * vn * nx; chip.vy -= 1.4 * vn * ny; chip.vx += (dx >= 0 ? 40 : -40); }
                }
              } else {
                chip.x = wx + Math.sign(dx || 1) * (CHIP_R + 1.5);
                chip.vx = -chip.vx * WALL_BOUNCE;
              }
            }
          }
        }
        // floor
        if (chip.y > FLOOR - CHIP_R) {
          chip.y = FLOOR - CHIP_R;
          chip.vy = -chip.vy * 0.2;
          chip.vx *= 0.6;
        }
        // speed limit keeps it looking like a real chip
        const sp = Math.hypot(chip.vx, chip.vy);
        if (sp > 650) { chip.vx *= 650 / sp; chip.vy *= 650 / sp; }
      }

      function drop() {
        if (dropping || chips <= 0) return;
        dropping = true;
        dropBtn.disabled = true;
        chips--;
        renderChips();
        chip = { x: aimX, y: 22, vx: (ctx.rng.next() - 0.5) * 10, vy: 0 };
        let last = performance.now();
        let settledFor = 0;
        let simTime = 0;
        const loop = (now) => {
          const realMs = now - last;
          if (realMs > 26) slowFrames++;
          if (slowFrames > 20 && k > 1.25) { slowFrames = 0; setRes(Math.max(1.25, k - 0.5)); }
          const frame = Math.min(0.033, (now - last) / 1000) * TIME_SCALE;
          last = now;
          const n = Math.ceil(frame / 0.003);
          for (let i = 0; i < n; i++) step(frame / n, now);
          simTime += frame;
          chipAngle += (chip.vx * frame) / CHIP_R; // print turns as it rolls
          draw();
          const onFloor = chip.y >= FLOOR - CHIP_R - 0.5;
          settledFor = onFloor && Math.abs(chip.vx) < 25 ? settledFor + frame : 0;
          if (settledFor > 0.25 || (onFloor && simTime > 14)) return land();
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      }

      async function land() {
        const slot = Math.max(0, Math.min(COLS - 1, Math.floor(chip.x / COL_W)));
        const val = SLOTS[slot];
        landGlow = { slot, t0: performance.now() };
        winnings += val;
        total.textContent = `Winnings: ${dollars(winnings)}`;
        if (val === 10000) { sfx.win(); confetti(60); } else if (val > 0) sfx.ding(); else sfx.bad();
        await sleep(900);
        chip = null;
        dropping = false;
        draw();
        if (chips > 0) dropBtn.disabled = false;
        else finish();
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
          reveal: items.map((it) => ({ item: it, text: money(it.price) })),
        }), 700);
    }
  },
};

// ---------- Punch a Bunch ----------
const PUNCH_TIERS = [
  [25000, 1], [10000, 2], [5000, 4], [1000, 8], [500, 10], [250, 10], [100, 15],
];
const PUNCH_VALUES = PUNCH_TIERS.flatMap(([v, n]) => Array(n).fill(v));

export const punchABunch = {
  id: 'punch-a-bunch',
  name: 'Punch a Bunch',
  type: 'Chance',
  icon: '👊',
  blurb: 'Call higher or lower to earn punches, then punch for cash.',
  goal: 'Keep $1,000 or more',
  flairInfo: 'Big cash kept: $1,000 per point, so $10,000 or more is full flair',
  rules: [
    'Four prizes are shown with a price. Say whether the real price is higher or lower to earn a punch.',
    'Punch a hole in the 50-hole board. The odds board shows every amount and how many are left.',
    'Keep what you punch, or throw it away and punch again if you have punches left.',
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
      const realIsHigher = ctx.rng.chance(0.5);
      const shown = fakePrice(it.price, ctx.rng, { minOff: 0.1, maxOff: 0.3, dir: realIsHigher ? -1 : 1 });
      let locked = false;
      area.append(
        h('div', { class: 'mini-progress center' }, `Prize ${idx + 1} of 4`),
        h('div', { class: 'solo-card' }, itemCard(it, { size: 'medium', extra: h('div', { class: 'price-tag' }, money(shown)) })),
        h('p', { class: 'prompt' }, `Is the real price higher or lower than ${money(shown)}?`),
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
      const left = Object.fromEntries(PUNCH_TIERS.map(([v, n]) => [v, n]));
      let current = null;
      let busy = false;
      const odds = h('div', { class: 'odds-board' });
      const renderOdds = () => {
        const remaining = Object.values(left).reduce((a, b) => a + b, 0);
        const big = PUNCH_TIERS.filter(([v]) => v >= 1000).reduce((a, [v]) => a + left[v], 0);
        odds.innerHTML = '';
        odds.append(
          h('div', { class: 'odds-head' }, h('b', {}, 'What’s left on the board'), h('span', {}, `${remaining} holes`)),
          h('div', { class: 'odds-grid' }, PUNCH_TIERS.map(([v, n]) =>
            h('div', { class: `odds-row ${left[v] === 0 ? 'gone' : ''} ${v >= 1000 ? 'big' : ''}` },
              h('span', { class: 'odds-amt' }, dollars(v)),
              h('span', { class: 'odds-bar' }, h('i', { style: { width: (left[v] / 15) * 100 + '%' } })),
              h('span', { class: 'odds-count' }, `${left[v]} of ${n}`)))),
          h('div', { class: 'odds-foot' }, `Chance a punch is $1,000 or more: ${Math.round((big / remaining) * 100)}%`)
        );
      };
      renderOdds();
      const msg = h('p', { class: 'prompt' }, 'Pick a hole to punch!');
      const actions = h('div', { class: 'choice-row' });
      const holes = values.map((v, i) =>
        h('button', { type: 'button', class: 'punch-hole', 'aria-label': `Hole ${i + 1}`, onclick: () => punch(i) }, h('span', {}, ''))
      );
      area.append(odds, msg, h('div', { class: 'punch-board' }, holes), actions);

      function punch(i) {
        if (busy || holes[i].classList.contains('punched')) return;
        busy = true;
        punches--;
        renderBar();
        current = values[i];
        left[current]--;
        renderOdds();
        holes[i].classList.add('punched');
        holes[i].firstChild.textContent = dollars(current);
        current >= 5000 ? sfx.win() : sfx.pop();
        msg.textContent = `You punched ${dollars(current)}!`;
        actions.innerHTML = '';
        if (punches > 0) {
          actions.append(
            bigButton(`Keep ${dollars(current)}`, () => finish(current), 'btn-gold'),
            bigButton('Throw it back', () => {
              msg.textContent = `Pick another hole (${punches} left)`;
              actions.innerHTML = '';
              busy = false;
              holes[i].classList.add('discarded');
            }, 'btn-ghost')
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
