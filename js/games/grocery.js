// Grocery games (Kroger): Grocery Game, Hi Lo
import { h, money, itemCard, clamp, sleep } from '../lib.js';
import { sfx } from '../audio.js';
import { bigButton } from '../ui.js';

export const groceryGame = {
  id: 'grocery-game',
  name: 'Grocery Game',
  type: 'Grocery',
  icon: '🛒',
  blurb: 'Fill the cart so the total lands between $20 and $22.',
  goal: 'Total between $20.00 and $22.00',
  flairInfo: 'Land within 25¢ of $21.00 for full flair, within 60¢ for half',
  rules: [
    'Pick a grocery item and choose how many to buy. Each item can only be bought once.',
    'The register adds it up. Keep shopping until you reach at least $20.',
    'Finish between $20 and $22 and you win. Go over $22 and you lose.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ store: 'kroger', min: 1.2, max: 7.5, count: 5, distinct: true });
    let total = 0;
    let selected = null;
    let qty = 1;
    let over = false;
    const bought = new Set();

    const reg = h('div', { class: 'register' }, h('div', { class: 'register-label' }, 'TOTAL'), h('div', { class: 'register-total' }, money(0)));
    const zone = h('div', { class: 'register-zone' }, 'Target: $20.00 – $22.00');
    const grid = h('div', { class: 'card-grid five' });
    const receipt = h('div', { class: 'receipt' });
    const qtyVal = h('span', { class: 'qty-val' }, '1');
    const sheet = h('div', { class: 'qty-sheet hidden' },
      h('div', { class: 'qty-title' }),
      h('div', { class: 'qty-row' },
        h('button', { type: 'button', class: 'qty-btn', onclick: () => setQty(qty - 1) }, '−'),
        qtyVal,
        h('button', { type: 'button', class: 'qty-btn', onclick: () => setQty(qty + 1) }, '+')),
      h('div', { class: 'choice-row' },
        bigButton('Cancel', () => closeSheet(), 'btn-ghost'),
        bigButton('Ring it up', () => buy(), 'btn-gold'))
    );
    const cards = items.map((it) => itemCard(it, { onClick: () => openSheet(it) }));
    grid.append(...cards);
    ctx.stage.append(reg, zone, grid, sheet, receipt);

    function setQty(n) {
      qty = Math.max(1, Math.min(6, n));
      qtyVal.textContent = String(qty);
      sfx.tick();
    }
    function openSheet(it) {
      if (over || bought.has(it.id)) return;
      selected = it;
      setQty(1);
      sheet.querySelector('.qty-title').textContent = `How many: ${it.name}?`;
      sheet.classList.remove('hidden');
    }
    function closeSheet() { sheet.classList.add('hidden'); selected = null; }

    async function buy() {
      if (!selected || over) return;
      const it = selected;
      closeSheet();
      bought.add(it.id);
      const card = cards[items.indexOf(it)];
      card.classList.add('bought');
      card.append(h('div', { class: 'price-tag' }, `${qty} × ${money(it.price)}`));
      const add = Math.round(it.price * qty * 100) / 100;
      const from = total;
      total = Math.round((total + add) * 100) / 100;
      receipt.prepend(h('div', { class: 'receipt-line' }, h('span', {}, `${qty} × ${it.name}`), h('b', {}, money(add))));
      // count up animation
      const totalEl = reg.querySelector('.register-total');
      const steps = 14;
      for (let i = 1; i <= steps; i++) {
        totalEl.textContent = money(from + (add * i) / steps);
        sfx.tick();
        await sleep(40);
      }
      totalEl.textContent = money(total);
      if (total > 22) return finish(false, 'over');
      if (total >= 20) return finish(true);
      if (bought.size === items.length) return finish(false, 'under');
      sfx.clack();
    }

    function finish(won, why) {
      over = true;
      reg.classList.add(won ? 'good' : 'bad');
      won ? sfx.win() : sfx.buzzer();
      const reveal = items.map((it) => ({ item: it, text: money(it.price) }));
      let skill;
      if (won) skill = 0.5 + 0.5 * clamp(1 - Math.abs(total - 21));
      else if (why === 'over') skill = 0.4 * clamp(1 - (total - 22) / 6);
      else skill = 0.3 * clamp(total / 20);
      ctx.later(() =>
        ctx.done({
          won,
          skill,
          flair: Math.abs(total - 21) <= 0.25 ? 1 : Math.abs(total - 21) <= 0.6 ? 0.5 : 0,
          line: won ? `${money(total)} is right in the zone!` : why === 'over' ? `${money(total)} went over $22.` : `You ran out of items at ${money(total)}.`,
          reveal,
        }), 1300);
    }
  },
};

export const hiLo = {
  id: 'hi-lo',
  name: 'Hi Lo',
  type: 'Grocery',
  icon: '📊',
  blurb: 'Find the three most expensive grocery items.',
  goal: 'Pick all 3 of the most expensive items',
  flairInfo: 'Lock in fast: full flair within 6 seconds, none after 26',
  rules: [
    'Six grocery items are on the board with their prices hidden.',
    'Pick the three you think are the most expensive.',
    'Get all three right and you win.',
  ],
  play(ctx) {
    const items = ctx.pool.pick({ store: 'kroger', min: 0.8, max: 16, count: 6, distinct: true, spread: 0.05 });
    const top = [...items].sort((a, b) => b.price - a.price).slice(0, 3);
    const picked = new Set();
    let locked = false;
    const start = performance.now();
    const counter = h('div', { class: 'pick-counter' }, 'Picked 0 of 3');
    const lockBtn = bigButton('Lock it in', () => lock(), 'btn-gold');
    lockBtn.disabled = true;
    const cards = items.map((it) =>
      itemCard(it, { onClick: () => toggle(it), extra: h('div', { class: 'hilo-badge' }, 'HI') })
    );
    ctx.stage.append(
      h('p', { class: 'prompt' }, 'Tap the 3 most expensive items'),
      counter,
      h('div', { class: 'card-grid six' }, cards),
      h('div', { class: 'center' }, lockBtn)
    );
    function toggle(it) {
      if (locked) return;
      const c = cards[items.indexOf(it)];
      if (picked.has(it)) { picked.delete(it); c.classList.remove('is-hi'); }
      else if (picked.size < 3) { picked.add(it); c.classList.add('is-hi'); }
      sfx.tap();
      counter.textContent = `Picked ${picked.size} of 3`;
      lockBtn.disabled = picked.size !== 3;
    }
    async function lock() {
      if (locked || picked.size !== 3) return;
      locked = true;
      lockBtn.disabled = true;
      let correct = 0;
      for (const [i, it] of items.entries()) {
        const c = cards[i];
        c.append(h('div', { class: 'price-tag' }, money(it.price)));
        if (picked.has(it)) {
          if (top.includes(it)) { correct++; c.classList.add('is-correct'); sfx.good(); }
          else { c.classList.add('is-wrong'); sfx.bad(); }
        } else if (top.includes(it)) c.classList.add('was-top');
        await sleep(350);
      }
      const won = correct === 3;
      const secs = (performance.now() - start) / 1000;
      ctx.later(() =>
        ctx.done({
          won,
          skill: correct / 3,
          flair: won ? clamp(1 - (secs - 6) / 20) : 0,
          line: won ? 'All three HI picks were right!' : `You got ${correct} of 3.`,
          reveal: [...items].sort((a, b) => b.price - a.price).map((x) => ({ item: x, text: money(x.price) })),
        }), 1200);
    }
  },
};
