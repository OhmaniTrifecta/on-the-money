// Reusable UI pieces: price keypad, confetti, countdown clock.
import { h } from './lib.js';
import { sfx } from './audio.js';

// Price keypad. Works with taps and with a physical keyboard.
// Returns { el, value(), set(v), clear(), destroy() }.
export function keypad({ prefix = '$', maxLen = 4, onEnter, onChange, enterLabel = 'Enter', cents = false } = {}) {
  let val = '';
  const display = h('div', { class: 'kp-display' });
  const render = () => {
    let shown = val;
    if (cents) {
      const n = (parseInt(val || '0', 10) / 100).toFixed(2);
      shown = val ? n : '0.00';
    }
    display.textContent = prefix + (shown || '');
    display.classList.toggle('empty', !val);
    onChange && onChange(value());
  };
  const value = () => (cents ? parseInt(val || '0', 10) / 100 : parseInt(val || '0', 10));
  const press = (k) => {
    if (k === 'del') val = val.slice(0, -1);
    else if (k === 'enter') {
      if (!val) return;
      sfx.tap();
      onEnter && onEnter(value());
      return;
    } else if (val.length < maxLen) {
      if (val === '' && k === '0' && !cents) return;
      val += k;
    }
    sfx.tick();
    render();
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'enter'];
  const grid = h(
    'div',
    { class: 'kp-grid' },
    keys.map((k) =>
      h(
        'button',
        {
          type: 'button',
          class: `kp-key ${k === 'enter' ? 'kp-enter' : ''} ${k === 'del' ? 'kp-del' : ''}`,
          onclick: () => press(k),
          'aria-label': k === 'del' ? 'Delete' : k === 'enter' ? enterLabel : k,
        },
        k === 'del' ? '⌫' : k === 'enter' ? enterLabel : k
      )
    )
  );
  const onKey = (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') press('enter');
    else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  const el = h('div', { class: 'keypad' }, display, grid);
  render();
  return {
    el,
    value,
    set(v) { val = String(v); render(); },
    clear() { val = ''; render(); },
    disable(on = true) { el.classList.toggle('disabled', on); },
    destroy() { window.removeEventListener('keydown', onKey); },
  };
}

// Confetti burst over the whole screen.
export function confetti(n = 120) {
  const layer = h('div', { class: 'confetti-layer' });
  const colors = ['#ffd23f', '#ff3864', '#2de2e6', '#7cff6b', '#ff8c42', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const p = h('i', {
      style: {
        left: Math.random() * 100 + 'vw',
        background: colors[i % colors.length],
        animationDelay: Math.random() * 0.4 + 's',
        animationDuration: 1.8 + Math.random() * 1.6 + 's',
        transform: `rotate(${Math.random() * 360}deg)`,
        width: 6 + Math.random() * 6 + 'px',
        height: 8 + Math.random() * 10 + 'px',
      },
    });
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 4000);
}

// Countdown clock. onTick(secondsLeft), onEnd().
export function countdown(seconds, { onTick, onEnd } = {}) {
  const start = performance.now();
  let raf = 0;
  let lastWhole = seconds;
  let stopped = false;
  const loop = (t) => {
    if (stopped) return;
    const left = Math.max(0, seconds - (t - start) / 1000);
    onTick && onTick(left);
    const whole = Math.ceil(left);
    if (whole !== lastWhole) {
      lastWhole = whole;
      if (whole <= 5 && whole > 0) sfx.tick();
    }
    if (left <= 0) {
      stopped = true;
      onEnd && onEnd();
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      return Math.max(0, seconds - (performance.now() - start) / 1000);
    },
  };
}

export function bigButton(label, onClick, cls = '') {
  return h('button', { type: 'button', class: `btn ${cls}`, onclick: (e) => { sfx.tap(); onClick(e); } }, label);
}
