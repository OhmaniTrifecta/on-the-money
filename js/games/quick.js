// Quick games: Double Prices, Squeeze Play
import { h, money, dollars, itemCard, accuracy, clamp, fakePrice, noFreeNine } from '../lib.js';
import { sfx } from '../audio.js';

const speedFlair = (startedAt) => clamp(1 - ((performance.now() - startedAt) / 1000 - 3) / 12);

export const doublePrices = {
  id: 'double-prices',
  name: 'Double Prices',
  type: 'Quick pick',
  icon: '⚖️',
  blurb: 'One prize, two prices. Pick the real one.',
  goal: 'Pick the real price',
  flairInfo: 'Answer fast: full flair within 3 seconds, none after 15',
  rules: [
    'One prize is shown with two price tags.',
    'One price is real and the other is fake. Both end the same way, so look at the whole number.',
    'Pick the real price to win.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ min: 2, max: 3000 });
    const fake = fakePrice(item.price, ctx.rng, { minOff: 0.12, maxOff: 0.3 });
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
  goal: 'Remove the one digit that doesn’t belong',
  flairInfo: 'Answer fast: full flair within 3 seconds, none after 15',
  rules: [
    "A prize's price (in whole dollars) is shown with one extra digit tucked inside.",
    'Tap the digit that does not belong. You cannot remove the first or last digit.',
    'Leave the right price behind and you win.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ store: 'bestbuy', min: 100, max: 5000, filter: noFreeNine });
    const real = String(Math.floor(item.price));
    let shown;
    for (let tries = 0; tries < 20; tries++) {
      const pos = ctx.rng.int(1, real.length - 1);
      const d = String(ctx.rng.int(0, 9));
      shown = real.slice(0, pos) + d + real.slice(pos);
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
