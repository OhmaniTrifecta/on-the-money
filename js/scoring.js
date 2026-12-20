// Scoring: every segment is scored on a fixed scale so a show is worth
// at most 1,000 points no matter which prizes come up.
//   6 pricing games × 100  (win 50 + skill up to 40 + flair up to 10)
//   Big Wheel          100
//   Showcase           200  (accuracy up to 150 + double showcase 50)
//   Streak bonuses     up to 100
import { accuracy, clamp } from './lib.js';
import { GAMES, GROUPS } from './games/index.js';

export const MAX_SHOW = 1000;
export const STREAK_CAP = 100;

export function scoreGame(result, player) {
  const win = result.won ? 50 : 0;
  const skill = Math.round(clamp(result.skill || 0) * 40);
  const flair = Math.round(clamp(result.flair || 0) * 10);
  let streakBonus = 0;
  if (player) {
    if (result.won) {
      player.streak = (player.streak || 0) + 1;
      if (player.streak >= 2) {
        streakBonus = Math.min(5 * (player.streak - 1), STREAK_CAP - (player.streakTotal || 0));
        player.streakTotal = (player.streakTotal || 0) + streakBonus;
      }
    } else {
      player.streak = 0;
    }
  }
  return { win, skill, flair, streakBonus, total: win + skill + flair + streakBonus };
}

// Big Wheel: points equal the cents total; over $1.00 scores zero.
export function scoreWheel(totalCents) {
  return totalCents > 100 ? 0 : totalCents;
}
export function wheelHint(totalCents) {
  if (totalCents > 100) return 'none';
  if (totalCents >= 90) return 'reveal';
  if (totalCents >= 70) return 'range';
  return 'none';
}

// Showcase: accuracy up to 150, plus 50 for being within 5% without going over.
export function scoreShowcase(bid, actual) {
  if (bid > actual) return { acc: 0, double: 0, total: 0, over: true };
  const acc = Math.round(150 * accuracy(bid, actual, 0.02, 0.4));
  const double = (actual - bid) / actual <= 0.05 ? 50 : 0;
  return { acc, double, total: acc + double, over: false };
}

// Draw 6 different games for a show, keeping each half varied:
// each half gets one game from each variety group when possible.
export function drawLineup(rng, excluded = []) {
  const allowed = GAMES.map((g) => g.id).filter((id) => !excluded.includes(id));
  const pool = allowed.length >= 6 ? allowed : GAMES.map((g) => g.id);
  const used = new Set();
  const half = () => {
    const picks = [];
    for (const key of rng.shuffle(Object.keys(GROUPS))) {
      const opts = rng.shuffle(GROUPS[key].filter((id) => pool.includes(id) && !used.has(id)));
      if (opts.length) { picks.push(opts[0]); used.add(opts[0]); }
    }
    while (picks.length < 3) {
      const rest = rng.shuffle(pool.filter((id) => !used.has(id)));
      picks.push(rest[0]);
      used.add(rest[0]);
    }
    return rng.shuffle(picks);
  };
  return [...half(), ...half()];
}
