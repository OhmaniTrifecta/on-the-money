// On the Money: app shell, menus and the show engine.
import { h, makeRng, randomSeed, todayKey, Pool, money, dollars, itemCard } from './lib.js';
import { GAMES, GAME_BY_ID } from './games/index.js';
import { scoreGame, drawLineup, MAX_SHOW } from './scoring.js';
import { playWheel } from './wheel.js';
import { playShowcase } from './showcase.js';
import { logoSVG } from './logo.js';
import { sfx } from './audio.js';
import { bigButton, confetti } from './ui.js';
import * as store from './storage.js';
import { IS_SAMPLE_DATA } from './data/items.js';

const app = document.getElementById('app');
let cleanups = [];
let timers = [];

function clearScreen() {
  cleanups.forEach((f) => { try { f(); } catch { /* ignore */ } });
  timers.forEach(clearTimeout);
  cleanups = [];
  timers = [];
  app.innerHTML = '';
  window.scrollTo(0, 0);
}

function screen(cls, ...children) {
  clearScreen();
  const el = h('main', { class: `screen ${cls}` }, ...children);
  app.append(el);
  return el;
}

function topBar({ title = '', onBack = null, right = null } = {}) {
  return h('header', { class: 'topbar' },
    onBack ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back', onclick: () => { sfx.tap(); onBack(); } }, '‹') : h('span', { class: 'icon-spacer' }),
    h('div', { class: 'topbar-title' }, title),
    right || h('span', { class: 'icon-spacer' })
  );
}

function modal(title, body, buttons) {
  const wrap = h('div', { class: 'modal-wrap' });
  const close = () => wrap.remove();
  wrap.append(h('div', { class: 'modal' },
    h('h3', {}, title),
    typeof body === 'string' ? h('p', {}, body) : body,
    h('div', { class: 'choice-row' }, buttons.map(([label, fn, cls]) => bigButton(label, () => { close(); fn && fn(); }, cls)))
  ));
  document.body.append(wrap);
  return close;
}

// ================= HOME =================
function home() {
  const s = screen('home',
    h('div', { class: 'marquee-frame' },
      h('div', { class: 'home-logo', html: logoSVG() }),
      h('p', { class: 'tagline' }, 'The pricing game show in your pocket')),
    h('div', { class: 'home-actions' },
      bigButton('▶  Play a Show', () => setupPlayers({ mode: 'random' }), 'btn-gold btn-huge'),
      h('div', { class: 'tile-grid' },
        tile('📅', 'Daily Challenge', 'Same show for everyone today', () => setupPlayers({ mode: 'daily' })),
        tile('🛠️', 'Custom Show', 'Pick all 6 games', () => customBuilder()),
        tile('🎯', 'Practice', 'Play any game solo', () => practicePicker()),
        tile('🏆', 'High Scores', 'Your best shows', () => highScores())
      )),
    h('footer', { class: 'home-footer' },
      h('button', { type: 'button', class: 'link-btn', onclick: () => howToPlay() }, 'How it works'),
      h('span', {}, '·'),
      h('button', { type: 'button', class: 'link-btn', onclick: () => settings() }, 'Settings'),
      IS_SAMPLE_DATA ? h('div', { class: 'sample-note' }, 'Using sample Kroger and Best Buy items and prices. Live prices are coming soon.') : null)
  );
  return s;
}

function tile(icon, title, sub, onClick) {
  return h('button', { type: 'button', class: 'tile', onclick: () => { sfx.tap(); onClick(); } },
    h('span', { class: 'tile-icon' }, icon),
    h('span', { class: 'tile-title' }, title),
    h('span', { class: 'tile-sub' }, sub));
}

// ================= HOW TO PLAY =================
function howToPlay() {
  screen('page',
    topBar({ title: 'How it works', onBack: home }),
    h('section', { class: 'panel' },
      h('h2', {}, 'A show'),
      h('ol', { class: 'steps-list' },
        h('li', {}, h('b', {}, '3 pricing games'), ' drawn at random from the game pool'),
        h('li', {}, h('b', {}, 'The Big Wheel'), ': spin once or twice toward $1.00'),
        h('li', {}, h('b', {}, '3 more pricing games'), ', never a repeat in the same show'),
        h('li', {}, h('b', {}, 'The Showcase'), ': bid on a themed bundle, closest without going over'))),
    h('section', { class: 'panel' },
      h('h2', {}, 'Scoring (1,000 max)'),
      h('div', { class: 'score-table' },
        row('Each pricing game', '100'),
        row('   Win by the show’s rules', '50'),
        row('   Skill: how accurately you priced', 'up to 40'),
        row('   Flair: a small bonus for style', 'up to 10'),
        row('Big Wheel (points = cents)', '100'),
        row('Showcase accuracy', 'up to 150'),
        row('Double Showcase (within 5%)', '50'),
        row('Win streak bonuses', 'up to 100')),
      h('p', { class: 'muted' }, 'Flair is a small bonus, never more than 10 points a game, for doing something with style: answering fast, nailing an exact price, or a lucky big payout in Plinko or Punch a Bunch. Each game’s intro card says exactly what earns its flair.'),
      h('p', { class: 'muted' }, 'Points come from how well you play, not how expensive the prizes are. Accuracy is judged in percent, so a $4 cereal and a $900 TV count the same. Win games in a row for streak bonuses: +5, +10, +15 and so on.')),
    h('section', { class: 'panel' },
      h('h2', {}, 'Hot seat'),
      h('p', {}, 'Add players before a show. Everyone plays the same games in the same order, each with their own prizes, and passes the phone between turns. Nobody plays against anyone else: the scoreboard just compares totals, like golf.'))
  );
  function row(a, b) { return h('div', { class: 'score-row' }, h('span', {}, a), h('b', {}, b)); }
}

// ================= SETTINGS =================
function settings() {
  const st = store.getSettings();
  const soundToggle = h('button', { type: 'button', class: `toggle ${st.sound ? 'on' : ''}`, onclick: () => {
    store.setSettings({ sound: !store.getSettings().sound });
    soundToggle.classList.toggle('on', store.getSettings().sound);
  } }, h('span'));
  const excl = new Set(st.excluded);
  const list = h('div', { class: 'game-toggle-list' }, GAMES.map((g) => {
    const t = h('button', { type: 'button', class: `toggle small ${excl.has(g.id) ? '' : 'on'}`, onclick: () => {
      if (excl.has(g.id)) excl.delete(g.id);
      else {
        if (GAMES.length - excl.size <= 6) { modal('Keep at least 6', 'A show needs at least 6 games turned on.', [['OK']]); return; }
        excl.add(g.id);
      }
      store.setSettings({ excluded: [...excl] });
      t.classList.toggle('on', !excl.has(g.id));
    } }, h('span'));
    return h('div', { class: 'game-toggle' }, h('span', {}, `${g.icon}  ${g.name}`), t);
  }));
  screen('page',
    topBar({ title: 'Settings', onBack: home }),
    h('section', { class: 'panel' }, h('div', { class: 'setting-row' }, h('span', {}, 'Sound effects'), soundToggle)),
    h('section', { class: 'panel' }, h('h2', {}, 'Games in random shows'), h('p', { class: 'muted' }, 'Turn off games you don’t want drawn in random shows and daily challenges you start.'), list),
    h('section', { class: 'panel' },
      bigButton('Reset all scores and settings', () =>
        modal('Reset everything?', 'This deletes your high scores, practice bests and saved shows on this device. It can’t be undone.', [
          ['Cancel', null, 'btn-ghost'], ['Reset', () => { store.resetAll(); home(); }, 'btn-red'],
        ]), 'btn-ghost'))
  );
}

// ================= PLAYER SETUP =================
function setupPlayers({ mode, lineup = null }) {
  let names = [...store.getLastNames()];
  const listEl = h('div', { class: 'player-list' });
  const render = () => {
    listEl.innerHTML = '';
    names.forEach((n, i) => {
      const input = h('input', { class: 'player-input', value: n, maxlength: 14, 'aria-label': `Player ${i + 1} name`,
        oninput: (e) => { names[i] = e.target.value; } });
      listEl.append(h('div', { class: 'player-row' },
        h('span', { class: 'player-num' }, String(i + 1)),
        input,
        names.length > 1 ? h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Remove player', onclick: () => { names.splice(i, 1); render(); } }, '✕') : null));
    });
    addBtn.style.display = names.length >= 6 ? 'none' : '';
    hint.textContent = names.length > 1
      ? 'Hot seat: everyone plays the same games in the same order with their own prizes. Pass the phone when it says so.'
      : 'Solo show. Add players to play hot seat.';
  };
  const addBtn = bigButton('+ Add player', () => { names.push(`Player ${names.length + 1}`); render(); }, 'btn-ghost');
  const hint = h('p', { class: 'muted' });
  const titles = { random: 'Play a Show', daily: `Daily Challenge · ${todayKey()}`, custom: 'Custom Show' };
  screen('page',
    topBar({ title: titles[mode], onBack: mode === 'custom' ? () => customBuilder(lineup) : home }),
    h('section', { class: 'panel' },
      h('h2', {}, 'Who’s playing?'),
      listEl, addBtn, hint),
    h('section', { class: 'panel show-preview' },
      h('div', { class: 'flow-chips' },
        ['Game', 'Game', 'Game', 'Wheel', 'Game', 'Game', 'Game', 'Showcase'].map((t, i) =>
          h('span', { class: `flow-chip ${t === 'Wheel' ? 'wheel' : t === 'Showcase' ? 'showcase' : ''}` },
            mode === 'custom' && t === 'Game' ? GAME_BY_ID[lineup[i > 3 ? i - 1 : i]].icon : t === 'Wheel' ? '🎡' : t === 'Showcase' ? '🎁' : '?')))),
    h('div', { class: 'sticky-cta' }, bigButton('Start the show!', () => {
      names = names.map((n, i) => n.trim() || `Player ${i + 1}`);
      store.setLastNames(names);
      startShow({ mode, names, lineup });
    }, 'btn-gold btn-huge'))
  );
  render();
}

// ================= CUSTOM SHOW BUILDER =================
function customBuilder(initial = null) {
  const slots = initial ? [...initial] : Array(6).fill(null);
  const slotEl = h('div', { class: 'slot-row' });
  const startBtn = bigButton('Continue', () => setupPlayers({ mode: 'custom', lineup: [...slots] }), 'btn-gold btn-huge');
  const presetWrap = h('div');
  const renderSlots = () => {
    slotEl.innerHTML = '';
    slots.forEach((id, i) => {
      const g = id && GAME_BY_ID[id];
      slotEl.append(h('button', { type: 'button', class: `slot ${g ? 'filled' : ''}`, onclick: () => { slots[i] = null; sfx.tap(); renderAll(); } },
        h('span', { class: 'slot-num' }, i < 3 ? `Game ${i + 1}` : `Game ${i + 1}`),
        h('span', { class: 'slot-icon' }, g ? g.icon : '+'),
        h('span', { class: 'slot-name' }, g ? g.name : 'Empty')));
      if (i === 2) slotEl.append(h('div', { class: 'slot-divider' }, '🎡'));
    });
    startBtn.disabled = slots.some((s) => !s);
  };
  const gridEl = h('div', { class: 'game-grid' });
  const renderGrid = () => {
    gridEl.innerHTML = '';
    GAMES.forEach((g) => {
      const used = slots.includes(g.id);
      gridEl.append(h('button', { type: 'button', class: `game-tile ${used ? 'used' : ''}`, onclick: () => {
        if (used) return;
        const free = slots.indexOf(null);
        if (free === -1) return;
        slots[free] = g.id;
        sfx.tap();
        renderAll();
      } }, h('span', { class: 'game-tile-icon' }, g.icon), h('span', { class: 'game-tile-name' }, g.name), h('span', { class: 'game-tile-type' }, g.type)));
    });
  };
  const renderPresets = () => {
    presetWrap.innerHTML = '';
    const presets = store.getPresets();
    if (!presets.length) return;
    presetWrap.append(h('h3', { class: 'sub-head' }, 'Saved shows'),
      h('div', { class: 'preset-list' }, presets.map((p) =>
        h('div', { class: 'preset' },
          h('button', { type: 'button', class: 'preset-load', onclick: () => { p.games.forEach((g, i) => (slots[i] = GAME_BY_ID[g] ? g : null)); sfx.tap(); renderAll(); } },
            h('b', {}, p.name), h('span', {}, p.games.map((g) => GAME_BY_ID[g]?.icon || '?').join(' '))),
          h('button', { type: 'button', class: 'icon-btn small', 'aria-label': `Delete ${p.name}`, onclick: () => { store.deletePreset(p.name); renderPresets(); } }, '✕')))));
  };
  const renderAll = () => { renderSlots(); renderGrid(); };
  const saveBtn = bigButton('Save this lineup', () => {
    if (slots.some((s) => !s)) { modal('Fill all 6 slots', 'Pick 6 games before saving.', [['OK']]); return; }
    const input = h('input', { class: 'player-input', placeholder: 'e.g. Family Favorites', maxlength: 24 });
    modal('Name this show', input, [['Cancel', null, 'btn-ghost'], ['Save', () => { store.savePreset(input.value.trim() || 'My Show', [...slots]); renderPresets(); }, 'btn-gold']]);
    setTimeout(() => input.focus(), 50);
  }, 'btn-ghost');
  const fillBtn = bigButton('🎲 Random fill', () => {
    const rng = makeRng(randomSeed());
    const free = rng.shuffle(GAMES.map((g) => g.id).filter((id) => !slots.includes(id)));
    slots.forEach((s, i) => { if (!s) slots[i] = free.pop(); });
    renderAll();
  }, 'btn-ghost');
  screen('page',
    topBar({ title: 'Custom Show', onBack: home }),
    h('section', { class: 'panel' },
      h('p', { class: 'muted' }, 'Tap games to fill the 6 slots. Tap a slot to clear it. The wheel and Showcase are added for you.'),
      slotEl,
      h('div', { class: 'choice-row' }, fillBtn, saveBtn),
      presetWrap),
    h('section', { class: 'panel' }, h('h3', { class: 'sub-head' }, 'Games'), gridEl),
    h('div', { class: 'sticky-cta' }, startBtn)
  );
  renderAll();
  renderPresets();
}

// ================= PRACTICE =================
function practicePicker() {
  const stats = store.getPractice();
  screen('page',
    topBar({ title: 'Practice', onBack: home }),
    h('p', { class: 'muted pad' }, 'Pick any game and play it as often as you like. Practice scores are kept separately, so they never count toward show high scores.'),
    h('div', { class: 'game-grid practice' }, GAMES.map((g) => {
      const st = stats[g.id];
      return h('button', { type: 'button', class: 'game-tile', onclick: () => { sfx.tap(); startShow({ mode: 'practice', names: ['You'], lineup: [g.id] }); } },
        h('span', { class: 'game-tile-icon' }, g.icon),
        h('span', { class: 'game-tile-name' }, g.name),
        h('span', { class: 'game-tile-type' }, st ? `Best ${st.best} · ${st.plays} play${st.plays === 1 ? '' : 's'}` : g.type));
    }))
  );
}

// ================= HIGH SCORES =================
function highScores(tab = 'random') {
  const sc = store.getScores();
  const lists = { random: sc.random, custom: sc.custom, daily: sc.daily[todayKey()] || [] };
  const tabs = h('div', { class: 'tabs' }, [['random', 'Random'], ['daily', 'Today'], ['custom', 'Custom'], ['practice', 'Practice']].map(([k, l]) =>
    h('button', { type: 'button', class: `tab ${tab === k ? 'active' : ''}`, onclick: () => highScores(k) }, l)));
  let body;
  if (tab === 'practice') {
    const pr = store.getPractice();
    const rows = GAMES.filter((g) => pr[g.id]).map((g) => {
      const p = pr[g.id];
      return h('div', { class: 'hs-row' }, h('span', { class: 'hs-rank' }, g.icon), h('span', { class: 'hs-name' }, g.name),
        h('span', { class: 'hs-meta' }, `${Math.round((p.wins / p.plays) * 100)}% wins · avg ${Math.round(p.total / p.plays)}`), h('b', { class: 'hs-score' }, p.best));
    });
    body = rows.length ? rows : [h('p', { class: 'muted center' }, 'No practice games yet.')];
  } else {
    const list = lists[tab];
    body = list.length ? list.map((e, i) => h('div', { class: `hs-row ${i === 0 ? 'top' : ''}` },
      h('span', { class: 'hs-rank' }, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1)),
      h('span', { class: 'hs-name' }, e.name),
      h('span', { class: 'hs-meta' }, e.date),
      h('b', { class: 'hs-score' }, e.score))) : [h('p', { class: 'muted center' }, 'No shows yet. Go set a record!')];
  }
  screen('page', topBar({ title: 'High Scores', onBack: home }), tabs, h('section', { class: 'panel hs-list' }, body));
}

// ================= SHOW ENGINE =================
const SEGMENTS = ['g0', 'g1', 'g2', 'wheel', 'g3', 'g4', 'g5', 'showcase'];
let show = null;

function startShow({ mode, names, lineup }) {
  const seed = mode === 'daily' ? `daily-${todayKey()}` : randomSeed();
  const lineupRng = makeRng(`${seed}|lineup`);
  const finalLineup = lineup || drawLineup(lineupRng, mode === 'daily' ? [] : store.getSettings().excluded);
  show = {
    mode,
    seed,
    lineup: finalLineup,
    segments: mode === 'practice' ? ['g0'] : SEGMENTS,
    seg: 0,
    turn: 0,
    players: names.map((name, i) => ({
      name, total: 0, streak: 0, streakTotal: 0, log: [], hint: 'none',
      pool: new Pool(makeRng(`${seed}|pool|${i}`)),
    })),
  };
  runTurn();
}

const gameForSeg = (segName) => GAME_BY_ID[show.lineup[+segName.slice(1)]];
const segLabel = (segName) => {
  if (segName === 'wheel') return 'The Big Wheel';
  if (segName === 'showcase') return 'The Showcase';
  if (show.mode === 'practice') return 'Practice';
  return `Game ${+segName.slice(1) + 1} of 6`;
};

function runTurn() {
  const segName = show.segments[show.seg];
  const player = show.players[show.turn];
  if (show.players.length > 1) passScreen(player, segName, () => intro(segName, player));
  else intro(segName, player);
}

function passScreen(player, segName, next) {
  screen('pass',
    h('div', { class: 'pass-card' },
      h('div', { class: 'pass-kicker' }, segLabel(segName)),
      h('div', { class: 'pass-emoji' }, '📱'),
      h('h2', {}, `Pass to ${player.name}`),
      h('p', { class: 'muted' }, 'Everyone else, no peeking!'),
      bigButton(`I'm ${player.name}, let's go!`, next, 'btn-gold btn-huge'))
  );
}

function gameHeader(segName, player) {
  return h('header', { class: 'game-header' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Quit show', onclick: () => confirmQuit() }, '✕'),
    h('div', { class: 'gh-center' },
      h('div', { class: 'gh-seg' }, segLabel(segName)),
      show.players.length > 1 ? h('div', { class: 'gh-player' }, player.name) : null),
    show.mode === 'practice' ? h('span', { class: 'icon-spacer' }) : h('div', { class: 'gh-score' }, h('small', {}, 'Score'), h('b', {}, player.total)));
}

function confirmQuit() {
  modal(show.mode === 'practice' ? 'Leave practice?' : 'Quit this show?', show.mode === 'practice' ? '' : 'Your progress in this show will be lost.', [
    ['Keep playing', null, 'btn-ghost'],
    ['Quit', () => { show = null; home(); }, 'btn-red'],
  ]);
}

function intro(segName, player) {
  if (segName === 'wheel') return playSegment(segName, player);
  if (segName === 'showcase') return playSegment(segName, player);
  const g = gameForSeg(segName);
  sfx.fanfare();
  screen('intro',
    gameHeader(segName, player),
    h('div', { class: 'intro-card pop-in' },
      h('div', { class: 'intro-icon' }, g.icon),
      h('div', { class: 'intro-type' }, g.type),
      h('h1', { class: 'intro-title' }, g.name),
      h('p', { class: 'intro-blurb' }, g.blurb),
      h('ol', { class: 'intro-rules' }, g.rules.map((r) => h('li', {}, r))),
      h('div', { class: 'intro-facts' },
        h('div', { class: 'fact goal' }, h('b', {}, '🎯 To win (50 pts)'), h('span', {}, g.goal)),
        h('div', { class: 'fact' }, h('b', {}, '📏 Skill (up to 40)'), h('span', {}, 'How accurately you priced things in this game')),
        h('div', { class: 'fact' }, h('b', {}, '✨ Flair (up to 10)'), h('span', {}, g.flairInfo)))),
    h('div', { class: 'sticky-cta' }, bigButton("Let's play!", () => playSegment(segName, player), 'btn-gold btn-huge'))
  );
}

function makeCtx(stage, segName, player, onDone) {
  let finished = false;
  return {
    stage,
    rng: makeRng(`${show.seed}|${show.turn}|${segName}|${show.mode === 'practice' ? randomSeed() : ''}`),
    pool: player.pool,
    later: (fn, ms) => timers.push(setTimeout(fn, ms)),
    cleanup: (fn) => cleanups.push(fn),
    done: (res) => { if (finished) return; finished = true; onDone(res); },
  };
}

function playSegment(segName, player) {
  const stage = h('div', { class: 'stage' });
  screen(`play play-${segName}`, gameHeader(segName, player), stage);
  if (segName === 'wheel') {
    playWheel(makeCtx(stage, segName, player, (res) => {
      player.hint = res.hint;
      player.total += res.points;
      player.log.push({ seg: segName, label: 'Big Wheel', icon: '🎡', points: res.points });
      wheelResult(res, player);
    }));
    return;
  }
  if (segName === 'showcase') {
    playShowcase(makeCtx(stage, segName, player, (res) => {
      player.total += res.total;
      player.log.push({ seg: segName, label: `Showcase: ${res.theme}`, icon: '🎁', points: res.total });
      showcaseResult(res, player);
    }), { hint: player.hint });
    return;
  }
  const g = gameForSeg(segName);
  stage.append(h('div', { class: 'goal-chip' }, h('b', {}, '🎯 Goal: '), g.goal));
  g.play(makeCtx(stage, segName, player, (res) => {
    const pts = scoreGame(res, show.mode === 'practice' ? null : player);
    player.total += pts.total;
    player.log.push({ seg: segName, label: g.name, icon: g.icon, points: pts.total, won: res.won });
    gameResult(g, res, pts, player, segName);
  }));
}

function breakdownRow(label, val, max) {
  return h('div', { class: 'bd-row' }, h('span', {}, label), h('b', {}, max ? `${val} / ${max}` : `+${val}`));
}

function gameResult(g, res, pts, player, segName) {
  if (res.won) { sfx.win(); confetti(90); } else sfx.lose();
  let practiceInfo = null;
  if (show.mode === 'practice') {
    const p = store.addPractice(g.id, pts.total);
    practiceInfo = h('div', { class: 'practice-info' }, p.isBest ? '⭐ New personal best!' : `Personal best: ${p.best}`);
  }
  screen('result',
    gameHeader(segName, player),
    h('div', { class: `result-card pop-in ${res.won ? 'won' : 'lost'}` },
      h('div', { class: 'result-badge' }, res.won ? 'WINNER!' : 'SO CLOSE!'),
      h('h2', { class: 'result-game' }, `${g.icon} ${g.name}`),
      h('p', { class: 'result-line' }, res.line),
      h('div', { class: 'reveal-list' }, (res.reveal || []).map((r) =>
        h('div', { class: 'reveal-row' }, h('span', { class: 'reveal-emoji' }, r.item.emoji), h('span', { class: 'reveal-name' }, r.item.name), h('b', {}, r.text)))),
      h('div', { class: 'breakdown' },
        breakdownRow('Win', pts.win, 50),
        breakdownRow('Skill', pts.skill, 40),
        breakdownRow('Flair', pts.flair, 10),
        pts.streakBonus ? breakdownRow(`🔥 ${player.streak}-game streak`, pts.streakBonus) : null,
        h('div', { class: 'bd-total' }, h('span', {}, 'Game score'), h('b', {}, pts.total))),
      practiceInfo,
      show.mode !== 'practice' ? h('div', { class: 'running' }, `Show total: `, h('b', {}, player.total)) : null),
    h('div', { class: 'sticky-cta' },
      show.mode === 'practice'
        ? h('div', { class: 'choice-row' },
          bigButton('Play again', () => startShow({ mode: 'practice', names: ['You'], lineup: show.lineup }), 'btn-gold'),
          bigButton('Other games', () => practicePicker(), 'btn-ghost'))
        : bigButton('Continue', () => advance(), 'btn-gold btn-huge'))
  );
}

function wheelResult(res, player) {
  const fmt = (c) => (c === 100 ? '$1.00' : `${c}¢`);
  const hintText = { reveal: '🎯 Showcase bonus: one item price will be revealed.', range: '🎯 Showcase bonus: you’ll get a price range for the total.', none: 'No Showcase bonus this time.' }[res.hint];
  screen('result',
    gameHeader('wheel', player),
    h('div', { class: `result-card pop-in ${res.points ? 'won' : 'lost'}` },
      h('div', { class: 'result-badge' }, res.cents === 100 ? 'ONE DOLLAR!' : res.points ? 'NICE SPIN!' : 'OVER!'),
      h('h2', { class: 'result-game' }, '🎡 Big Wheel'),
      h('p', { class: 'result-line' }, `Spins: ${res.spins.map(fmt).join(' + ')} = ${fmt(Math.min(res.cents, 999))}${res.cents > 100 ? ' (over)' : ''}`),
      h('div', { class: 'breakdown' }, h('div', { class: 'bd-total' }, h('span', {}, 'Wheel score'), h('b', {}, res.points))),
      h('p', { class: 'hint-line' }, hintText),
      h('div', { class: 'running' }, 'Show total: ', h('b', {}, player.total))),
    h('div', { class: 'sticky-cta' }, bigButton('Continue', () => advance(), 'btn-gold btn-huge'))
  );
}

function showcaseResult(res, player) {
  screen('result',
    gameHeader('showcase', player),
    h('div', { class: `result-card pop-in ${res.over ? 'lost' : 'won'}` },
      h('div', { class: 'result-badge' }, res.over ? 'OVERBID!' : res.double ? 'DOUBLE SHOWCASE!' : 'SHOWCASE!'),
      h('h2', { class: 'result-game' }, `🎁 ${res.theme}`),
      h('div', { class: 'showcase-compare' },
        h('div', {}, h('small', {}, 'Your bid'), h('b', {}, dollars(res.bid))),
        h('div', {}, h('small', {}, 'Actual retail'), h('b', {}, money(res.total)))),
      h('div', { class: 'reveal-list' }, res.items.map((it) =>
        h('div', { class: 'reveal-row' }, h('span', { class: 'reveal-emoji' }, it.emoji), h('span', { class: 'reveal-name' }, it.name), h('b', {}, money(it.price))))),
      h('div', { class: 'breakdown' },
        breakdownRow('Accuracy', res.acc, 150),
        breakdownRow('Double Showcase', res.double, 50),
        h('div', { class: 'bd-total' }, h('span', {}, 'Showcase score'), h('b', {}, res.total))),
      h('div', { class: 'running' }, 'Show total: ', h('b', {}, player.total))),
    h('div', { class: 'sticky-cta' }, bigButton(show.turn < show.players.length - 1 ? 'Continue' : 'See final scores', () => advance(), 'btn-gold btn-huge'))
  );
}

function advance() {
  if (show.turn < show.players.length - 1) {
    show.turn++;
    return runTurn();
  }
  show.turn = 0;
  show.seg++;
  if (show.seg >= show.segments.length) return finale();
  if (show.players.length > 1) return scoreboard(() => runTurn());
  runTurn();
}

function standings() {
  return [...show.players].sort((a, b) => b.total - a.total);
}

function scoreboard(next) {
  const upNext = segLabel(show.segments[show.seg]);
  screen('page scoreboard',
    h('div', { class: 'board-head' }, h('div', { class: 'pass-kicker' }, 'Scoreboard'), h('h2', {}, `Up next: ${upNext}`)),
    h('section', { class: 'panel' }, standings().map((p, i) =>
      h('div', { class: 'hs-row' },
        h('span', { class: 'hs-rank' }, i === 0 ? '👑' : String(i + 1)),
        h('span', { class: 'hs-name' }, p.name),
        h('span', { class: 'hs-meta' }, p.streak >= 2 ? `🔥 ${p.streak}` : ''),
        h('b', { class: 'hs-score' }, p.total)))),
    h('div', { class: 'sticky-cta' }, bigButton('Next round', next, 'btn-gold btn-huge'))
  );
}

function finale() {
  const date = todayKey();
  const ranked = standings();
  if (show.mode !== 'practice') {
    show.players.forEach((p) => store.addScore(show.mode, { name: p.name, score: p.total, date }));
  }
  sfx.fanfare();
  setTimeout(() => sfx.win(), 900);
  confetti(200);
  const top = ranked[0];
  const grade = (s) => (s >= 850 ? 'Legendary' : s >= 700 ? 'Superstar' : s >= 550 ? 'Crowd Favorite' : s >= 400 ? 'Solid Showing' : 'Rookie Run');
  const solo = show.players.length === 1;
  screen('page finale',
    h('div', { class: 'finale-head' },
      h('div', { class: 'home-logo small', html: logoSVG({ animated: true }) }),
      h('div', { class: 'pass-kicker' }, solo ? 'Final score' : `${top.name} wins the show!`),
      h('div', { class: 'finale-score' }, top.total, h('small', {}, ` / ${MAX_SHOW}`)),
      h('div', { class: 'grade' }, grade(top.total))),
    solo
      ? h('section', { class: 'panel' }, top.log.map((l) =>
        h('div', { class: 'hs-row' }, h('span', { class: 'hs-rank' }, l.icon), h('span', { class: 'hs-name' }, l.label), h('span', { class: 'hs-meta' }, l.won === undefined ? '' : l.won ? 'Won' : ''), h('b', { class: 'hs-score' }, l.points))),
        top.streakTotal ? h('div', { class: 'hs-row' }, h('span', { class: 'hs-rank' }, '🔥'), h('span', { class: 'hs-name' }, 'Streak bonuses (included above)'), h('span', { class: 'hs-meta' }), h('b', { class: 'hs-score' }, top.streakTotal)) : null)
      : h('section', { class: 'panel' }, ranked.map((p, i) =>
        h('div', { class: `hs-row ${i === 0 ? 'top' : ''}` }, h('span', { class: 'hs-rank' }, ['🥇', '🥈', '🥉'][i] || String(i + 1)), h('span', { class: 'hs-name' }, p.name), h('span', { class: 'hs-meta' }, grade(p.total)), h('b', { class: 'hs-score' }, p.total)))),
    h('div', { class: 'sticky-cta' }, h('div', { class: 'choice-row' },
      bigButton('Play again', () => {
        const names = show.players.map((p) => p.name);
        const mode = show.mode === 'daily' ? 'random' : show.mode;
        startShow({ mode, names, lineup: show.mode === 'custom' ? show.lineup : null });
      }, 'btn-gold'),
      bigButton('Home', () => home(), 'btn-ghost')))
  );
}

home();
