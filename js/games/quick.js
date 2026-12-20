// Quick pick games: Most Expensive, Double Prices, Squeeze Play
import { h, money, dollars, itemCard, accuracy, clamp } from '../lib.js';
import { sfx } from '../audio.js';
import { bigButton } from '../ui.js';

const speedFlair = (startedAt) => clamp(1 - ((performance.now() - startedAt) / 1000 - 3) / 12);

export const mostExpensive = {
  id: 'most-expensive',
  name: 'Most Expensive',
  type: 'Quick pick',
  icon: '💎',
  blurb: 'Three prizes. Pick the one that costs the most.',
  rules: [
    'You see three prizes with their prices hidden.',
    'Tap the one you think is the most expensive.',
    'Pick it and you win. Answer fast for bonus flair points.',
  ],
  play(ctx) {
    // Keep the three prices in the same ballpark so it's a real decision.
    const store = ctx.rng.pick(['kroger', 'bestbuy', 'bestbuy']);
    const anchor = ctx.pool.one({ store, min: store === 'kroger' ? 3 : 30, max: store === 'kroger' ? 15 : 1500 });
    const others = ctx.pool.pick({
      store, count: 2, spread: 0.08,
      min: anchor.price * 0.55, max: anchor.price * 1.8,
      filter: (i) => Math.abs(i.price - anchor.price) / Math.max(i.price, anchor.price) >= 0.08,
    });
    const items = ctx.rng.shuffle([anchor, ...others]);
    const sorted = [...items].sort((a, b) => b.price - a.price);
    const start = performance.now();
    let locked = false;
    const row = h('div', { class: 'card-row three' });
    const cards = items.map((it) =>
      itemCard(it, {
        onClick: () => choose(it),
        extra: h('div', { class: 'price-tag hidden-tag' }, '?'),
      })
    );
    row.append(...cards);
    ctx.stage.append(h('p', { class: 'prompt' }, 'Which prize is the most expensive?'), row);

    function choose(it) {
      if (locked) return;
      locked = true;
      sfx.tap();
      cards.forEach((c, i) => {
        const tag = c.querySelector('.price-tag');
        tag.textContent = money(items[i].price);
        tag.classList.remove('hidden-tag');
        if (items[i] === sorted[0]) c.classList.add('is-correct');
        if (items[i] === it) c.classList.add('is-picked');
        if (items[i] === it && it !== sorted[0]) c.classList.add('is-wrong');
      });
      const won = it === sorted[0];
      const second = it === sorted[1];
      won ? sfx.good() : sfx.bad();
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? 1 : second ? 0.4 : 0,
          flair: won ? speedFlair(start) : 0,
          line: won ? 'You found the most expensive prize!' : `The ${sorted[0].name} was the most expensive.`,
          reveal: sorted.map((x) => ({ item: x, text: money(x.price) })),
        }), 1400);
    }
  },
};

export const doublePrices = {
  id: 'double-prices',
  name: 'Double Prices',
  type: 'Quick pick',
  icon: '⚖️',
  blurb: 'One prize, two prices. Pick the real one.',
  rules: [
    'One prize is shown with two price tags.',
    'One price is real and the other is fake.',
    'Pick the real price to win. Answer fast for bonus flair points.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ min: 8, max: 3000 });
    const factor = ctx.rng.pick([0.72, 0.78, 0.82, 1.2, 1.26, 1.35]);
    let fake = item.price * factor;
    fake = item.price >= 100 ? Math.round(fake / 10) * 10 - 0.01 : Math.round(fake * 4) / 4 - 0.01;
    if (Math.abs(fake - item.price) < 0.5) fake = item.price + 3;
    const opts = ctx.rng.shuffle([item.price, fake]);
    const start = performance.now();
    let locked = false;
    const btns = opts.map((p) =>
      h('button', { type: 'button', class: 'price-choice', onclick: () => choose(p) }, money(p))
    );
    ctx.stage.append(
      h('div', { class: 'solo-card' }, itemCard(item, { size: 'large' })),
      h('p', { class: 'prompt' }, 'Which is the real price?'),
      h('div', { class: 'choice-row' }, btns)
    );
    function choose(p) {
      if (locked) return;
      locked = true;
      const won = p === item.price;
      btns.forEach((b, i) => {
        if (opts[i] === item.price) b.classList.add('is-correct');
        else if (opts[i] === p) b.classList.add('is-wrong');
      });
      won ? sfx.good() : sfx.bad();
      ctx.later(() =>
        ctx.done({
          won,
          skill: won ? 1 : 0,
          flair: won ? speedFlair(start) : 0,
          line: won ? 'That was the right price!' : `The real price was ${money(item.price)}.`,
          reveal: [{ item, text: money(item.price) }],
        }), 1300);
    }
  },
};

export const squeezePlay = {
  id: 'squeeze-play',
  name: 'Squeeze Play',
  type: 'Digit puzzle',
  icon: '🗜️',
  blurb: 'The price has one extra digit. Squeeze it out.',
  rules: [
    "A prize's price is shown with one extra digit tucked inside.",
    'Tap the digit that does not belong. You cannot remove the first or last digit.',
    'Leave the right price behind and you win.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ store: 'bestbuy', min: 100, max: 5000 });
    const real = String(Math.floor(item.price));
    // insert an extra digit somewhere between first and last
    let shown;
    for (let tries = 0; tries < 20; tries++) {
      const pos = ctx.rng.int(1, real.length - 1);
      const d = String(ctx.rng.int(0, 9));
      const s = real.slice(0, pos) + d + real.slice(pos);
      // make sure removing some other middle digit doesn't also make the real price
      shown = s;
      if (d !== real[pos] && d !== real[pos - 1]) break;
    }
    const start = performance.now();
    let locked = false;
    const digits = shown.split('').map((d, i) => {
      const middle = i > 0 && i < shown.length - 1;
      return h('button', {
        type: 'button',
        class: `digit-tile ${middle ? '' : 'locked'}`,
        disabled: !middle,
        onclick: () => remove(i),
      }, d);
    });
    ctx.stage.append(
      h('div', { class: 'solo-card' }, itemCard(item, { size: 'large' })),
      h('p', { class: 'prompt' }, 'Tap the digit to squeeze out (dollars only)'),
      h('div', { class: 'digit-row' }, h('span', { class: 'digit-dollar' }, '$'), digits)
    );
    function remove(i) {
      if (locked) return;
      locked = true;
      const left = shown.slice(0, i) + shown.slice(i + 1);
      const won = left === real;
      digits[i].classList.add('squeezed');
      won ? sfx.good() : sfx.bad();
      ctx.later(() => {
        ctx.done({
          won,
          skill: won ? 1 : 0.5 * accuracy(parseInt(left, 10), parseInt(real, 10), 0.02, 0.6),
          flair: won ? speedFlair(start) : 0,
          line: won ? `You squeezed it to ${dollars(+real)}!` : `You left ${dollars(+left)}. The price was ${dollars(+real)}.`,
          reveal: [{ item, text: money(item.price) }],
        });
      }, 1200);
    }
  },
};
