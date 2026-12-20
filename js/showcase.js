// The Showcase: bid on a themed bundle. Closest without going over.
import { h, money, dollars, itemCard, sleep } from './lib.js';
import { sfx } from './audio.js';
import { keypad, bigButton, confetti } from './ui.js';
import { scoreShowcase } from './scoring.js';

const THEMES = [
  { name: 'Game Night In', blurb: 'Grab the controllers, the snacks are on us!', big: ['gaming', 'tv'], mid: ['gaming', 'audio'], small: ['snacks', 'drinks'] },
  { name: 'Kitchen Makeover', blurb: 'Your kitchen is getting a glow-up!', big: ['appliances'], mid: ['kitchen'], small: ['pantry', 'breakfast'] },
  { name: 'Movie Night Deluxe', blurb: 'Lights down, sound up, popcorn ready.', big: ['tv'], mid: ['audio', 'movies'], small: ['snacks', 'frozen'] },
  { name: 'Home Office Upgrade', blurb: 'Work from home in style.', big: ['computers'], mid: ['computers', 'accessories'], small: ['drinks', 'snacks'] },
  { name: 'Backyard Bash', blurb: 'Fire up the grill and turn up the music!', big: ['audio', 'kitchen'], mid: ['kitchen', 'audio'], small: ['meat', 'drinks', 'produce'] },
  { name: 'Smart Home Takeover', blurb: 'A house that does the chores for you.', big: ['smarthome', 'tv'], mid: ['smarthome'], small: ['household'] },
  { name: 'Fitness Fresh Start', blurb: 'New year, new you!', big: ['fitness'], mid: ['phones', 'fitness'], small: ['produce', 'drinks'] },
  { name: 'Family Fun Day', blurb: 'Something for everyone in the house.', big: ['toys', 'cameras'], mid: ['toys', 'gaming'], small: ['snacks', 'pet'] },
  { name: 'Breakfast in Bed', blurb: 'Rise and shine, the easy way.', big: ['tv', 'appliances'], mid: ['kitchen'], small: ['breakfast', 'dairy'] },
  { name: 'Road Trip Ready', blurb: 'Pack the car, we are hitting the road!', big: ['phones', 'cameras'], mid: ['audio', 'accessories'], small: ['snacks', 'drinks'] },
];

export function buildShowcase(rng, pool) {
  const theme = rng.pick(THEMES);
  const items = [];
  const grab = (cats, store, min, max) => {
    const it = pool.one({ store, min, max, filter: (i) => cats.includes(i.cat) }) || pool.one({ store, min, max });
    if (it && !items.includes(it)) items.push(it);
  };
  grab(theme.big, 'bestbuy', 300, 5000);
  grab(theme.mid, 'bestbuy', 40, 600);
  if (rng.chance(0.6)) grab(theme.mid, 'bestbuy', 25, 400);
  grab(theme.small, 'kroger', 2, 30);
  grab(theme.small, 'kroger', 2, 30);
  const total = Math.round(items.reduce((a, b) => a + b.price, 0) * 100) / 100;
  return { theme, items, total };
}

export function playShowcase(ctx, { hint = 'none' } = {}) {
  const sc = buildShowcase(ctx.rng, ctx.pool);
  const total = sc.total;
  const list = h('div', { class: 'card-grid showcase-grid' });
  const hintBox = h('div', { class: 'hint-box hidden' });
  const prompt = h('p', { class: 'prompt' });
  const bidArea = h('div', { class: 'hidden' });
  ctx.stage.append(
    h('div', { class: 'showcase-header' },
      h('div', { class: 'showcase-kicker' }, 'Your Showcase'),
      h('h2', { class: 'showcase-title' }, sc.theme.name),
      h('p', { class: 'showcase-blurb' }, sc.theme.blurb)),
    list,
    hintBox,
    prompt,
    bidArea
  );

  let revealIdx = -1;
  if (hint === 'reveal') revealIdx = ctx.rng.int(0, sc.items.length - 1);

  (async () => {
    for (const [i, it] of sc.items.entries()) {
      const card = itemCard(it, { size: 'compact', cls: 'pop-in', priceText: i === revealIdx ? money(it.price) : null });
      list.append(card);
      sfx.pop();
      await sleep(550);
    }
    if (hint === 'reveal') {
      hintBox.textContent = `🎯 Wheel bonus: the ${sc.items[revealIdx].name} costs ${money(sc.items[revealIdx].price)}.`;
      hintBox.classList.remove('hidden');
    } else if (hint === 'range') {
      const lo = Math.floor((total * ctx.rng.pick([0.78, 0.82, 0.86])) / 100) * 100;
      const hi = Math.ceil((total * ctx.rng.pick([1.12, 1.18, 1.24])) / 100) * 100;
      hintBox.textContent = `🎯 Wheel bonus: the total is between ${dollars(lo)} and ${dollars(hi)}.`;
      hintBox.classList.remove('hidden');
    }
    prompt.textContent = 'What is your bid for the whole Showcase? Closest without going over!';
    const kp = keypad({ maxLen: 5, enterLabel: 'Bid', onEnter: (v) => bid(v) });
    ctx.cleanup(() => kp.destroy());
    bidArea.append(kp.el);
    bidArea.classList.remove('hidden');
    requestAnimationFrame(() => bidArea.scrollIntoView({ behavior: 'smooth', block: 'end' }));

    async function bid(v) {
      kp.destroy();
      bidArea.innerHTML = '';
      prompt.textContent = `You bid ${dollars(v)}. Let's see the actual retail prices…`;
      await sleep(900);
      const cards = list.querySelectorAll('.item-card');
      let running = 0;
      const totalEl = h('div', { class: 'showcase-total' }, money(0));
      bidArea.append(h('div', { class: 'showcase-compare' },
        h('div', {}, h('small', {}, 'Your bid'), h('b', {}, dollars(v))),
        h('div', {}, h('small', {}, 'Actual retail'), totalEl)));
      bidArea.classList.remove('hidden');
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      for (const [i, it] of sc.items.entries()) {
        if (!cards[i].querySelector('.item-price')) cards[i].append(h('div', { class: 'item-price' }, money(it.price)));
        cards[i].classList.add('revealed');
        running += it.price;
        totalEl.textContent = money(running);
        sfx.ding();
        await sleep(650);
      }
      totalEl.textContent = money(total);
      const s = scoreShowcase(v, total);
      if (s.over) { sfx.buzzer(); prompt.textContent = `Oh no, you went over by ${money(v - total)}.`; }
      else if (s.double) { sfx.win(); confetti(160); prompt.textContent = `Within 5%! That's a Double Showcase win!`; }
      else { sfx.good(); prompt.textContent = `You were ${money(total - v)} under. Nice bid!`; }
      await sleep(1800);
      ctx.done({ bid: v, total, ...s, theme: sc.theme.name, items: sc.items });
    }
  })();
}
