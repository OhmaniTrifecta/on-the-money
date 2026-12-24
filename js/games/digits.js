// Digit games: Lucky Seven, Dice Game
import { h, money, dollars, itemCard, clamp, sleep, noFreeNine } from '../lib.js';
import { sfx } from '../audio.js';
import { bigButton } from '../ui.js';

function digitSlots(priceStr, revealedCount) {
  return h('div', { class: 'digit-row big' },
    h('span', { class: 'digit-dollar' }, '$'),
    priceStr.split('').map((d, i) =>
      h('div', { class: `digit-slot ${i < revealedCount ? 'shown' : ''}` }, i < revealedCount ? d : '?')
    )
  );
}

export const luckySeven = {
  id: 'lucky-seven',
  name: 'Lucky Seven',
  type: 'Digit puzzle',
  icon: '🍀',
  blurb: 'Start with $7. Lose $1 for every number you miss.',
  goal: 'Finish with at least $1 left',
  flairInfo: 'Exact digit guesses: about 3 points each',
  rules: [
    'The big prize is shown with the first digit of its price.',
    'Guess each remaining digit, one at a time. You start with $7.',
    'For every number you are off on a digit, you lose $1. Finish with money left and you win.',
  ],
  play(ctx) {
    const item = ctx.pool.one({ store: 'bestbuy', min: 1000, max: 9999, filter: noFreeNine });
    const price = String(Math.floor(item.price));
    let cash = 7;
    let pos = 1;
    let totalOff = 0;
    let exact = 0;
    let busy = false;

    const slotsWrap = h('div');
    const bills = h('div', { class: 'bills' });
    const status = h('p', { class: 'prompt' });
    const pad = h('div', { class: 'digit-pad' });
    const renderBills = () => {
      bills.innerHTML = '';
      for (let i = 0; i < 7; i++) bills.append(h('div', { class: `bill ${i < cash ? '' : 'gone'}` }, '$1'));
    };
    const renderSlots = () => {
      slotsWrap.innerHTML = '';
      slotsWrap.append(digitSlots(price, pos));
      const slots = slotsWrap.querySelectorAll('.digit-slot');
      if (slots[pos]) slots[pos].classList.add('active');
    };
    for (let d = 0; d <= 9; d++) {
      pad.append(h('button', { type: 'button', class: 'digit-key', onclick: () => guess(d) }, String(d)));
    }
    renderBills();
    renderSlots();
    status.textContent = `Guess digit ${pos + 1} of ${price.length}`;
    ctx.stage.append(
      h('div', { class: 'solo-card' }, itemCard(item, { size: 'large' })),
      slotsWrap,
      h('div', { class: 'bank-label' }, 'Your money'),
      bills,
      status,
      pad
    );

    async function guess(d) {
      if (busy) return;
      busy = true;
      const actual = +price[pos];
      const off = Math.abs(actual - d);
      totalOff += off;
      if (off === 0) exact++;
      pos++;
      renderSlots();
      if (off === 0) {
        sfx.good();
        status.textContent = `You guessed ${d}. Exactly right!`;
      } else {
        sfx.bad();
        status.textContent = `You guessed ${d}. The digit was ${actual}: you lose $${Math.min(off, cash)}.`;
        for (let i = 0; i < off && cash > 0; i++) {
          cash--;
          renderBills();
          sfx.pop();
          await sleep(160);
        }
      }
      await sleep(900);
      if (pos >= price.length || cash <= 0) {
        pos = price.length;
        renderSlots();
        const won = cash > 0;
        ctx.later(() =>
          ctx.done({
            won,
            skill: clamp(1 - totalOff / ((price.length - 1) * 7)),
            flair: exact / (price.length - 1),
            line: won ? `You kept $${cash}, so the prize is yours!` : 'You ran out of money.',
            reveal: [{ item, text: money(item.price) }],
          }), 600);
        return;
      }
      status.textContent = `Guess digit ${pos + 1} of ${price.length}`;
      busy = false;
    }
  },
};

// Pip layout for each face on a 3x3 grid (visual only)
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function showFace(el, v) {
  el.innerHTML = '';
  el.setAttribute('aria-label', `Die showing ${v}`);
  for (let i = 0; i < 9; i++) el.append(h('span', { class: PIPS[v].includes(i) ? 'pip' : 'pip-gap' }));
}

export const diceGame = {
  id: 'dice-game',
  name: 'Dice Game',
  type: 'Digit puzzle',
  icon: '🎲',
  blurb: 'Roll for each digit and call higher or lower.',
  goal: 'Get every digit right',
  flairInfo: 'Rolling exact matches: about 3 points each',
  rules: [
    'The big prize has a price where every digit after the first is between 1 and 6.',
    'Roll the die for each digit. If it matches, that digit is yours.',
    "If it doesn't, say whether the real digit is higher or lower. Get every digit right to win.",
  ],
  play(ctx) {
    const ok = (i) => {
      const s = String(Math.floor(i.price));
      return s.length === 4 && s.slice(1).split('').every((c) => c >= '1' && c <= '6');
    };
    const item = ctx.pool.one({ store: 'bestbuy', min: 1000, max: 9999, filter: ok });
    const price = String(Math.floor(item.price));
    let pos = 1;
    let calls = 0;
    let goodCalls = 0;
    let exact = 0;
    let failed = false;

    const slotsWrap = h('div');
    const die = h('div', { class: 'die', role: 'img' });
    showFace(die, 5);
    const status = h('p', { class: 'prompt' }, 'Roll for the next digit');
    const actions = h('div', { class: 'choice-row' });
    const renderSlots = () => {
      slotsWrap.innerHTML = '';
      slotsWrap.append(digitSlots(price, pos));
      const slots = slotsWrap.querySelectorAll('.digit-slot');
      if (slots[pos]) slots[pos].classList.add('active');
    };
    renderSlots();
    ctx.stage.append(
      h('div', { class: 'solo-card' }, itemCard(item, { size: 'large' })),
      slotsWrap,
      h('div', { class: 'die-wrap' }, die),
      status,
      actions
    );
    showRoll();

    function showRoll() {
      actions.innerHTML = '';
      actions.append(bigButton('Roll the die', roll, 'btn-gold'));
    }

    async function roll() {
      actions.innerHTML = '';
      die.classList.add('rolling');
      let v = 1;
      for (let i = 0; i < 10; i++) {
        v = ctx.rng.int(1, 6);
        showFace(die, v);
        sfx.clack();
        await sleep(70 + i * 12);
      }
      die.classList.remove('rolling');
      const actual = +price[pos];
      if (v === actual) {
        exact++;
        sfx.good();
        status.textContent = `You rolled a ${v}. It's a match!`;
        return advance();
      }
      if (v === 1 || v === 6) {
        // only one possible direction
        calls++;
        goodCalls++;
        sfx.good();
        status.textContent = `You rolled a ${v}. The digit must be ${v === 1 ? 'higher' : 'lower'}, so it's yours!`;
        return advance();
      }
      status.textContent = `You rolled a ${v}. Is the real digit higher or lower?`;
      actions.append(
        bigButton('⬆ Higher', () => call(v, 'up', actual), 'btn-teal'),
        bigButton('⬇ Lower', () => call(v, 'down', actual), 'btn-pink')
      );
    }

    function call(v, dir, actual) {
      actions.innerHTML = '';
      calls++;
      const right = (dir === 'up' && actual > v) || (dir === 'down' && actual < v);
      if (right) {
        goodCalls++;
        sfx.good();
        status.textContent = `Correct, the digit is ${actual}!`;
        advance();
      } else {
        failed = true;
        sfx.bad();
        status.textContent = `Sorry, the digit was ${actual}.`;
        pos = price.length;
        renderSlots();
        finish();
      }
    }

    async function advance() {
      pos++;
      renderSlots();
      await sleep(1000);
      if (pos >= price.length) return finish();
      status.textContent = 'Roll for the next digit';
      showRoll();
    }

    function finish() {
      const won = !failed;
      ctx.later(() =>
        ctx.done({
          won,
          skill: calls ? goodCalls / calls : 1,
          flair: exact / (price.length - 1),
          line: won ? `You rolled your way to the ${item.name}!` : 'One wrong call ends the game.',
          reveal: [{ item, text: money(item.price) }],
        }), 1100);
    }
  },
};
