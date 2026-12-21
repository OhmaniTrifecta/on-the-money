// Shared helpers: seeded random numbers, money formatting, DOM helpers,
// and the item pool picker used by every game.
import { ITEMS } from './data/items.js';

// ---------- Seeded RNG ----------
function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

export function makeRng(seed) {
  let a = hashString(String(seed))();
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    chance: (p) => next() < p,
  };
  return rng;
}

export const randomSeed = () => Math.random().toString(36).slice(2, 10);
export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- Money ----------
export const money = (n) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dollars = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const wholeDollars = (price) => Math.floor(price);

// Accuracy score 0..1 based on percent off: full credit within `full`,
// sliding to zero at `zero`. Percent, not dollars, so a $4 cereal and a
// $900 TV are judged fairly.
export function accuracy(guess, actual, full = 0.02, zero = 0.5) {
  if (!actual) return 0;
  const off = Math.abs(guess - actual) / actual;
  if (off <= full) return 1;
  if (off >= zero) return 0;
  return 1 - (off - full) / (zero - full);
}

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// A believable wrong price: it keeps the real price's ending (so a real
// $249.99 gets fakes like $199.99 or $299.99, and a real $3.29 gets $2.79 or
// $3.89). Endings never give the answer away.
// dir: +1 fake above the real price, -1 below, 0 either.
export function fakePrice(real, rng, { minOff = 0.12, maxOff = 0.35, dir = 0 } = {}) {
  const cents = Math.round((real - Math.floor(real)) * 100);
  const whole = Math.floor(real);
  for (let t = 0; t < 40; t++) {
    const up = dir ? dir > 0 : rng.chance(0.5);
    const target = real * (1 + (up ? 1 : -1) * (minOff + rng.next() * (maxOff - minOff)));
    let fake;
    if (real >= 1000) fake = Math.floor(target / 100) * 100 + (whole % 100) + cents / 100;
    else if (real >= 20) fake = Math.floor(target / 10) * 10 + (whole % 10) + cents / 100;
    else fake = Math.floor(target * 10) / 10 + (cents % 10) / 100;
    fake = Math.round(fake * 100) / 100;
    const off = Math.abs(fake - real) / real;
    if (fake >= 0.5 && off >= minOff * 0.6 && (!dir || (dir > 0) === (fake > real))) return fake;
  }
  return Math.round(real * (dir < 0 ? 0.75 : 1.3) * 100) / 100;
}

// For digit games: skip prices whose last dollar digit is 9, since most
// store prices end that way and it would be a free digit.
export const noFreeNine = (i) => Math.floor(i.price) % 10 !== 9;

// ---------- DOM ----------
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const storeLabel = (store) => (store === 'kroger' ? 'Kroger' : 'Best Buy');

// Product card. `priceText` null hides the price.
export function itemCard(item, { priceText = null, size = '', extra = null, onClick = null, cls = '' } = {}) {
  return h(
    onClick ? 'button' : 'div',
    { class: `item-card ${size} ${cls}`, onclick: onClick, type: onClick ? 'button' : null },
    h('div', { class: `item-art cat-${item.cat} ${item.img ? 'has-photo' : ''}` },
      item.img
        ? h('img', { src: item.img, alt: item.name, loading: 'lazy', onerror: (e) => { e.target.replaceWith(h('span', { class: 'item-emoji' }, item.emoji)); } })
        : h('span', { class: 'item-emoji' }, item.emoji)),
    h('div', { class: `store-pill store-${item.store}` }, storeLabel(item.store)),
    h('div', { class: 'item-text' },
      item.brand ? h('div', { class: 'item-brand' }, item.brand) : null,
      h('div', { class: 'item-name' }, item.name)),
    priceText != null ? h('div', { class: 'item-price' }, priceText) : null,
    extra
  );
}

// ---------- Item pool ----------
// A Pool is created per player per show so items never repeat for that
// player during the show.
export class Pool {
  constructor(rng) {
    this.rng = rng;
    this.used = new Set();
  }
  candidates({ store = 'any', min = 0, max = Infinity, filter = null } = {}) {
    return ITEMS.filter(
      (i) =>
        !this.used.has(i.id) &&
        (store === 'any' || i.store === store) &&
        i.price >= min &&
        i.price <= max &&
        (!filter || filter(i))
    );
  }
  // Pick `count` items. distinct: no two items share a price (rounded to
  // `distinctBy` decimals) so comparisons are always decidable.
  pick(opts = {}) {
    const { count = 1, distinct = false, distinctBy = 2, spread = null } = opts;
    let cands = this.rng.shuffle(this.candidates(opts));
    if (cands.length < count) {
      // fall back to allowing repeats from earlier in the show
      this.used.clear();
      cands = this.rng.shuffle(this.candidates(opts));
    }
    const out = [];
    const prices = new Set();
    for (const c of cands) {
      const key = c.price.toFixed(distinctBy);
      if (distinct && prices.has(key)) continue;
      if (spread && out.some((o) => Math.abs(o.price - c.price) / Math.max(o.price, c.price) < spread)) continue;
      out.push(c);
      prices.add(key);
      if (out.length === count) break;
    }
    out.forEach((o) => this.used.add(o.id));
    return out;
  }
  one(opts = {}) {
    return this.pick({ ...opts, count: 1 })[0];
  }
}
