// Local saves: settings, high scores, practice bests, custom show presets.
// Browser storage can be unavailable (private mode), so every call is guarded.
const KEY = 'onthemoney.v1';

const DEFAULTS = {
  settings: { sound: true, excluded: [] },
  scores: { random: [], custom: [], daily: {} },
  practice: {},
  presets: [],
  lastNames: ['Player 1'],
};

let cache = null;

function load() {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...structuredClone(DEFAULTS), ...JSON.parse(raw) } : structuredClone(DEFAULTS);
  } catch {
    cache = structuredClone(DEFAULTS);
  }
  return cache;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable: keep in memory */
  }
}

export const getSettings = () => load().settings;
export function setSettings(patch) {
  Object.assign(load().settings, patch);
  save();
}

export const getLastNames = () => load().lastNames;
export function setLastNames(names) {
  load().lastNames = names;
  save();
}

// mode: 'random' | 'custom' | 'daily'
export function addScore(mode, entry) {
  const d = load();
  if (mode === 'daily') {
    const key = entry.date;
    d.scores.daily[key] = [...(d.scores.daily[key] || []), entry].sort((a, b) => b.score - a.score).slice(0, 10);
  } else {
    d.scores[mode] = [...d.scores[mode], entry].sort((a, b) => b.score - a.score).slice(0, 10);
  }
  save();
}
export const getScores = () => load().scores;

export function addPractice(gameId, score) {
  const d = load();
  const p = d.practice[gameId] || { best: 0, plays: 0, wins: 0, total: 0 };
  p.plays += 1;
  p.total += score;
  if (score >= 50) p.wins += 1;
  const isBest = score > p.best;
  if (isBest) p.best = score;
  d.practice[gameId] = p;
  save();
  return { ...p, isBest };
}
export const getPractice = () => load().practice;

export const getPresets = () => load().presets;
export function savePreset(name, games) {
  const d = load();
  d.presets = [...d.presets.filter((p) => p.name !== name), { name, games }];
  save();
}
export function deletePreset(name) {
  const d = load();
  d.presets = d.presets.filter((p) => p.name !== name);
  save();
}

export function resetAll() {
  cache = structuredClone(DEFAULTS);
  save();
}
