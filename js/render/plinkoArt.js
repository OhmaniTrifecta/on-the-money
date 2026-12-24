// Plinko art: "2.5D" look on a flat, straight-on camera.
// One light, above and to the left. Everything that never moves is drawn
// once to an offscreen canvas; each frame only the chip, glows and glass.
// Every object is drawn at its true collision size and position.

const LIGHT = { x: -0.55, y: -0.7, z: 0.55 }; // toward the light (screen y points down)
const LEN = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z);
const L = { x: LIGHT.x / LEN, y: LIGHT.y / LEN, z: LIGHT.z / LEN };
const SHADOW = { x: 1.6, y: 2.4 }; // shadows fall down and to the right

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
}

// Small seeded noise so the grain is the same every time
function noiseRng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const SLOT_COLORS = {
  10000: ['#fff1a8', '#ffd23f', '#c98a00'],
  1000: ['#ff8aa6', '#ff3864', '#a3123a'],
  500: ['#8af6f8', '#2de2e6', '#0d8f93'],
  100: ['#8af6f8', '#2de2e6', '#0d8f93'],
  0: ['#5d4a96', '#3b2a6e', '#20144a'],
};

export function buildBoardLayer(geo, k) {
  const { W, H, COLS, COL_W, SLOT_TOP, FLOOR, PEG_R, PEGS, SLOTS, dollars } = geo;
  const c = mkCanvas(W * k, H * k);
  const g = c.getContext('2d');
  g.scale(k, k);

  // --- Backboard: painted wood, lit unevenly from the top left ---
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#2a1764');
  base.addColorStop(1, '#170b3e');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  // wood grain, stretched vertically (the board's long direction)
  const rnd = noiseRng(7);
  g.save();
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W;
    const w = 0.4 + rnd() * 1.4;
    g.globalAlpha = 0.025 + rnd() * 0.04;
    g.fillStyle = rnd() < 0.5 ? '#000' : '#9a86ff';
    g.beginPath();
    const wob = (rnd() - 0.5) * 6;
    g.moveTo(x, 0);
    g.bezierCurveTo(x + wob, H * 0.33, x - wob, H * 0.66, x + wob * 0.5, H);
    g.lineWidth = w;
    g.strokeStyle = g.fillStyle;
    g.stroke();
  }
  g.restore();
  // key light pool near the light, falling off to the corners
  const pool = g.createRadialGradient(W * 0.22, H * 0.05, 10, W * 0.3, H * 0.2, H * 0.95);
  pool.addColorStop(0, 'rgba(255,240,210,0.20)');
  pool.addColorStop(0.45, 'rgba(255,240,210,0.05)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = pool;
  g.fillRect(0, 0, W, H);
  const vig = g.createRadialGradient(W * 0.4, H * 0.35, H * 0.25, W * 0.5, H * 0.5, H * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);

  // Drop rail at the top: a shallow groove the chip is aimed from
  const railY = 22;
  const rail = g.createLinearGradient(0, railY - 13, 0, railY + 13);
  rail.addColorStop(0, 'rgba(0,0,0,0.35)');
  rail.addColorStop(0.15, 'rgba(0,0,0,0.12)');
  rail.addColorStop(0.85, 'rgba(255,255,255,0.03)');
  rail.addColorStop(1, 'rgba(255,255,255,0.12)');
  g.fillStyle = rail;
  g.fillRect(0, railY - 13, W, 26);

  // --- Slot bins: deep boxes with thickness ---
  for (let i = 0; i < COLS; i++) {
    const x0 = i * COL_W, x1 = x0 + COL_W;
    const v = SLOTS[i];
    const [hi, mid, lo] = SLOT_COLORS[v] || SLOT_COLORS[0];
    // dark inside
    const inside = g.createLinearGradient(0, SLOT_TOP, 0, FLOOR);
    inside.addColorStop(0, '#07021a');
    inside.addColorStop(1, '#120830');
    g.fillStyle = inside;
    g.fillRect(x0, SLOT_TOP, COL_W, FLOOR - SLOT_TOP);
    // back plate with the value: rich paint, lit at the top-left
    const px = x0 + 4, py = SLOT_TOP + 9, pw = COL_W - 8, ph = FLOOR - SLOT_TOP - 13;
    const plate = g.createLinearGradient(px, py, px + pw * 0.6, py + ph);
    plate.addColorStop(0, hi);
    plate.addColorStop(0.35, mid);
    plate.addColorStop(1, lo);
    g.fillStyle = plate;
    roundRect(g, px, py, pw, ph, 5);
    g.fill();
    // bright edge facing the light, thin dark edge opposite
    g.save();
    roundRect(g, px, py, pw, ph, 5);
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(px + 1, py + ph); g.lineTo(px + 1, py + 1); g.lineTo(px + pw, py + 1); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.beginPath(); g.moveTo(px + pw - 0.6, py); g.lineTo(px + pw - 0.6, py + ph - 0.6); g.lineTo(px, py + ph - 0.6); g.stroke();
    // shadow cast by the bin's near (top) edge and its left wall
    const topShade = g.createLinearGradient(0, py, 0, py + 16);
    topShade.addColorStop(0, 'rgba(0,0,0,0.55)');
    topShade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = topShade;
    g.fillRect(px, py, pw, 16);
    const leftShade = g.createLinearGradient(px, 0, px + 9, 0);
    leftShade.addColorStop(0, 'rgba(0,0,0,0.45)');
    leftShade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = leftShade;
    g.fillRect(px, py, 9, ph);
    g.restore();
    // value, painted on and slightly embossed
    g.save();
    g.translate(px + pw / 2, py + ph / 2 + 2);
    g.rotate(-Math.PI / 2);
    g.font = '900 13px Nunito, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = v === 0 ? '$0' : dollars(v);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillText(label, -0.6, -0.6);
    g.fillStyle = v === 0 ? '#c9bcff' : '#1a0b3d';
    g.fillText(label, 0, 0);
    g.restore();
    // lit inner wall on the right side (it faces the light)
    const wallLit = g.createLinearGradient(x1 - 5, 0, x1, 0);
    wallLit.addColorStop(0, 'rgba(255,255,255,0)');
    wallLit.addColorStop(1, 'rgba(255,240,220,0.16)');
    g.fillStyle = wallLit;
    g.fillRect(x1 - 5, SLOT_TOP, 5, FLOOR - SLOT_TOP);
  }
  // bin floor lip (the floor the chip rests on) and the frame below it
  const lip = g.createLinearGradient(0, FLOOR, 0, H);
  lip.addColorStop(0, '#d9c27a');
  lip.addColorStop(0.25, '#fff3c0');
  lip.addColorStop(0.5, '#b8902a');
  lip.addColorStop(1, '#5a3d00');
  g.fillStyle = lip;
  g.fillRect(0, FLOOR, W, H - FLOOR);

  // --- Divider rods: metal cylinders 3px wide, true size ---
  for (let i = 1; i < COLS; i++) {
    const x = i * COL_W;
    // soft shadow down-right onto the bin
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(x + 1.5, SLOT_TOP + 3, 2.4, FLOOR - SLOT_TOP - 3);
    drawRod(g, x - 1.5, SLOT_TOP, 3, FLOOR - SLOT_TOP);
  }

  // --- Pegs: chrome studs, true radius, with contact + cast shadow ---
  for (const p of PEGS) {
    drawPegShadow(g, p.x, p.y, PEG_R);
  }
  for (const p of PEGS) {
    drawPeg(g, p.x, p.y, PEG_R);
  }

  // --- The raised frame (drawn in CSS around the canvas) shades the board ---
  const fw = 14;
  let sh = g.createLinearGradient(0, 0, 0, fw);
  sh.addColorStop(0, 'rgba(0,0,0,0.6)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, W, fw);
  sh = g.createLinearGradient(0, 0, fw, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.55)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, fw, H);
  // the far edges catch a little light
  sh = g.createLinearGradient(W - 5, 0, W, 0);
  sh.addColorStop(0, 'rgba(255,240,210,0)');
  sh.addColorStop(1, 'rgba(255,240,210,0.08)');
  g.fillStyle = sh;
  g.fillRect(W - 5, 0, 5, H);
  return c;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Vertical metal rod: shaded across its width like a cylinder.
function drawRod(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, 0, x + w, 0);
  gr.addColorStop(0, '#fffbe8');   // bright line facing the light
  gr.addColorStop(0.18, '#f1d98a');
  gr.addColorStop(0.45, '#b98d22');
  gr.addColorStop(0.7, '#6b4a06');
  gr.addColorStop(0.88, '#8f6a1a'); // a little bounced light
  gr.addColorStop(1, '#3a2600');
  g.fillStyle = gr;
  g.fillRect(x, y + w / 2, w, h - w / 2);
  // rounded cap
  const cap = g.createRadialGradient(x + w * 0.35, y + w * 0.35, 0.2, x + w / 2, y + w / 2, w * 0.7);
  cap.addColorStop(0, '#fffbe8');
  cap.addColorStop(0.6, '#c99b2c');
  cap.addColorStop(1, '#4a3200');
  g.fillStyle = cap;
  g.beginPath();
  g.arc(x + w / 2, y + w / 2, w / 2, 0, Math.PI * 2);
  g.fill();
}

function drawPegShadow(g, x, y, r) {
  // soft cast shadow, offset away from the light
  const s = g.createRadialGradient(x + SHADOW.x, y + SHADOW.y, 0, x + SHADOW.x, y + SHADOW.y, r * 2.2);
  s.addColorStop(0, 'rgba(0,0,0,0.55)');
  s.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  s.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = s;
  g.beginPath();
  g.arc(x + SHADOW.x, y + SHADOW.y, r * 2.2, 0, Math.PI * 2);
  g.fill();
  // tight contact shadow where it meets the board
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.beginPath();
  g.arc(x + 0.5, y + 0.7, r * 1.05, 0, Math.PI * 2);
  g.fill();
}

// Chrome peg: several sharp light/dark bands, highlight toward the light.
function drawPeg(g, x, y, r) {
  const body = g.createRadialGradient(x - r * 0.45, y - r * 0.5, 0, x, y, r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.22, '#fff6d6');
  body.addColorStop(0.42, '#c8b98a');
  body.addColorStop(0.58, '#f4ead0');
  body.addColorStop(0.78, '#7d6a3f');
  body.addColorStop(1, '#2f2410');
  g.fillStyle = body;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  // thin dark edge on the side away from the light
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.arc(x, y, r - 0.3, -0.2, Math.PI * 0.95);
  g.stroke();
  // crisp specular dot
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.arc(x - r * 0.38, y - r * 0.42, r * 0.22, 0, Math.PI * 2);
  g.fill();
}

// ---------- The hero chip ----------
// Shaded pixel by pixel: a white plastic disc with a rounded red rim,
// reflecting a simple room (a bright window up-left, a warm lamp up-right,
// the dark ceiling and the glowing slot row below). The shading sprite is
// rotation-free; the printed "$" and wear marks are drawn rotated on top,
// so the print turns as the chip rolls while the reflections stay put.
const chipCache = new Map();

function env(rx, ry, rz) {
  // reflection direction -> brightness and color of the "room"
  let r = 0.10, gg = 0.06, b = 0.20; // dim purple studio
  // window: up and to the left, with mullions
  if (rx > -0.82 && rx < -0.18 && ry > -0.86 && ry < -0.3) {
    const mull = Math.abs(rx + 0.5) < 0.025 || Math.abs(ry + 0.58) < 0.025;
    const v = mull ? 0.35 : 1.0;
    r = v; gg = v * 0.98; b = v * 0.94;
  }
  // warm lamp: small and bright, up and to the right
  const d = Math.hypot(rx - 0.42, ry + 0.62);
  const lamp = Math.exp(-(d * d) / 0.006) * 1.2;
  r += lamp; gg += lamp * 0.82; b += lamp * 0.5;
  // the glowing slot row and board below
  if (ry > 0.35) {
    const t = Math.min(1, (ry - 0.35) / 0.5);
    r += 0.28 * t; gg += 0.2 * t; b += 0.05 * t;
  }
  // facing the viewer: the dark room behind the camera
  if (rz > 0.92) { r *= 0.8; gg *= 0.8; b *= 0.85; }
  return [r, gg, b];
}

function buildChipSprites(R, scale) {
  const key = `${R}|${scale}`;
  if (chipCache.has(key)) return chipCache.get(key);
  const pad = 2;
  const size = Math.ceil((R + pad) * 2 * scale);
  const diffuse = mkCanvas(size, size);
  const spec = mkCanvas(size, size);
  const dctx = diffuse.getContext('2d');
  const sctx = spec.getContext('2d');
  const dimg = dctx.createImageData(size, size);
  const simg = sctx.createImageData(size, size);
  const c = size / 2;
  const RIM = 0.8; // where the flat face meets the rounded rim
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - c) / (R * scale);
      const dy = (py + 0.5 - c) / (R * scale);
      const rr = Math.hypot(dx, dy);
      if (rr > 1.0) continue;
      const aa = Math.min(1, (1.0 - rr) * R * scale); // soft edge
      // normal: slightly domed face, rounded rim
      let nx, ny, nz;
      if (rr < RIM) {
        nx = dx * 0.42; ny = dy * 0.42; nz = 1;
      } else {
        const t = (rr - RIM) / (1 - RIM); // 0..1 across the rim
        const ang = t * Math.PI * 0.46;
        const s = Math.sin(ang);
        nx = (dx / rr) * s; ny = (dy / rr) * s; nz = Math.cos(ang);
      }
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl; ny /= nl; nz /= nl;
      // base color: white face, red rim ring, thin dark groove between
      let ar, ag, ab;
      if (rr < RIM - 0.04) { ar = 0.97; ag = 0.96; ab = 0.98; }
      else if (rr < RIM) { ar = 0.45; ag = 0.08; ab = 0.16; }
      else { ar = 0.95; ag = 0.16; ab = 0.3; }
      const diff = (rr < RIM ? 0.5 : 0.3) + 0.7 * Math.max(0, nx * L.x + ny * L.y + nz * L.z);
      // bounced light from below on the rim
      const bounce = rr > RIM ? Math.max(0, ny) * 0.18 : 0;
      // reflection of the room
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
      const [er, eg, eb] = env(rx, ry, rz);
      const fres = 0.06 + 0.5 * Math.pow(1 - nz, 3);
      const gloss = rr < RIM ? 0.34 : 0.42;
      const k = gloss + fres;
      const i = (py * size + px) * 4;
      dimg.data[i] = Math.min(255, 255 * ar * (diff + bounce));
      dimg.data[i + 1] = Math.min(255, 255 * ag * (diff + bounce));
      dimg.data[i + 2] = Math.min(255, 255 * ab * (diff + bounce));
      dimg.data[i + 3] = 255 * aa;
      const sr = Math.min(1, er * k), sg = Math.min(1, eg * k), sb = Math.min(1, eb * k);
      const sa = Math.max(sr, sg, sb);
      if (sa > 0.01) {
        simg.data[i] = (255 * sr) / sa;
        simg.data[i + 1] = (255 * sg) / sa;
        simg.data[i + 2] = (255 * sb) / sa;
        simg.data[i + 3] = 255 * sa * aa;
      }
    }
  }
  dctx.putImageData(dimg, 0, 0);
  sctx.putImageData(simg, 0, 0);
  const out = { diffuse, spec, size, scale };
  chipCache.set(key, out);
  return out;
}

// Wear marks: a few faint scratches fixed to the chip (they turn with it)
const WEAR = (() => {
  const r = noiseRng(42);
  return Array.from({ length: 6 }, () => ({
    a: r() * Math.PI * 2, rad: 0.2 + r() * 0.45, len: 0.25 + r() * 0.5, w: 0.04 + r() * 0.05,
  }));
})();

export function drawChip(g, x, y, R, angle, { lift = 0, ghost = false } = {}) {
  const sp = buildChipSprites(R, 6);
  g.save();
  if (ghost) g.globalAlpha = 0.92;
  // soft cast shadow: farther and softer as the chip lifts off the board
  const off = 1 + lift;
  const sx = x + SHADOW.x * off * 1.2, sy = y + SHADOW.y * off * 1.2;
  const sr = R * (1.15 + lift * 0.15);
  const sh = g.createRadialGradient(sx, sy, R * 0.3, sx, sy, sr + 2);
  sh.addColorStop(0, `rgba(0,0,0,${0.5 - lift * 0.15})`);
  sh.addColorStop(0.7, `rgba(0,0,0,${0.28 - lift * 0.08})`);
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.beginPath();
  g.arc(sx, sy, sr + 2, 0, Math.PI * 2);
  g.fill();
  // body shading (fixed light)
  const d = (sp.size / sp.scale);
  g.drawImage(sp.diffuse, x - d / 2, y - d / 2, d, d);
  // printed "$" and wear marks turn with the roll
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.arc(0, 0, R * 0.74, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#c8103f';
  g.font = `900 ${R * 1.3}px Nunito, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', 0, R * 0.08);
  g.strokeStyle = 'rgba(60,40,80,0.09)';
  g.lineCap = 'round';
  for (const w of WEAR) {
    g.lineWidth = R * w.w;
    g.beginPath();
    g.arc(0, 0, R * w.rad, w.a, w.a + w.len);
    g.stroke();
  }
  g.restore();
  // reflections stay still while the chip turns
  g.globalCompositeOperation = 'screen';
  g.drawImage(sp.spec, x - d / 2, y - d / 2, d, d);
  g.restore();
}

// Glow for the jackpot slot and for a slot that just paid out:
// a bright core, a colored falloff, and light spilling onto the board.
export function drawSlotGlow(g, geo, slot, strength) {
  if (strength <= 0) return;
  const { COL_W, SLOT_TOP, FLOOR } = geo;
  const cx = slot * COL_W + COL_W / 2;
  const cy = (SLOT_TOP + FLOOR) / 2;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const spill = g.createRadialGradient(cx, cy, 4, cx, cy, COL_W * 2.2);
  spill.addColorStop(0, `rgba(255,214,90,${0.55 * strength})`);
  spill.addColorStop(0.4, `rgba(255,170,40,${0.18 * strength})`);
  spill.addColorStop(1, 'rgba(255,150,0,0)');
  g.fillStyle = spill;
  g.fillRect(cx - COL_W * 2.2, cy - COL_W * 2.2, COL_W * 4.4, COL_W * 4.4);
  const core = g.createLinearGradient(cx - COL_W / 2, 0, cx + COL_W / 2, 0);
  core.addColorStop(0, 'rgba(255,240,180,0)');
  core.addColorStop(0.5, `rgba(255,250,220,${0.14 * strength})`);
  core.addColorStop(1, 'rgba(255,240,180,0)');
  g.fillStyle = core;
  g.fillRect(cx - COL_W / 2, SLOT_TOP + 8, COL_W, FLOOR - SLOT_TOP - 10);
  g.restore();
}

// Faint glass in front of the board, made once.
export function buildGlassLayer(W, H, k) {
  const c = mkCanvas(W * k, H * k);
  const g = c.getContext('2d');
  g.scale(k, k);
  // broad soft sheen from the top-left light
  const sheen = g.createLinearGradient(0, 0, W * 0.7, H * 0.55);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.025)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);
  // two crisp diagonal streaks
  g.save();
  g.translate(W * 0.12, -H * 0.05);
  g.rotate(0.5);
  const s1 = g.createLinearGradient(0, 0, 30, 0);
  s1.addColorStop(0, 'rgba(255,255,255,0)');
  s1.addColorStop(0.5, 'rgba(255,255,255,0.07)');
  s1.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s1;
  g.fillRect(0, 0, 30, H * 1.4);
  g.fillStyle = 'rgba(255,255,255,0.045)';
  g.fillRect(42, 0, 6, H * 1.4);
  g.restore();
  return c;
}
