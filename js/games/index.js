import { doublePrices, squeezePlay } from './quick.js';
import { luckySeven, diceGame } from './digits.js';
import { clockGame, rangeGame, cliffHangers } from './timed.js';
import { groceryGame, hiLo } from './grocery.js';
import { plinko, punchABunch } from './chance.js';

// Duplicate-style games were removed (for example Most Expensive, which is
// Hi Lo with fewer items). See GAME-LIST.md for the full list and why.
export const GAMES = [
  plinko, clockGame, cliffHangers, groceryGame, hiLo, punchABunch,
  diceGame, luckySeven, rangeGame, squeezePlay, doublePrices,
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));

// Variety groups used when drawing a random show, so each half mixes
// quick games, puzzles and board/physical games.
export const GROUPS = {
  quick: ['double-prices', 'squeeze-play', 'hi-lo'],
  puzzle: ['lucky-seven', 'dice-game', 'clock-game', 'grocery-game'],
  board: ['plinko', 'punch-a-bunch', 'cliff-hangers', 'range-game'],
};
