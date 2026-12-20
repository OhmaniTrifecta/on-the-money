# On the Money

The pricing game show in your pocket. Play classic pricing games with Kroger and Best Buy items, spin the Big Wheel and bid on the Showcase.

## Modes
- **Play a Show**: 3 pricing games, the Big Wheel, 3 more games, then the Showcase. Games never repeat in a show.
- **Daily Challenge**: the same show for everyone today.
- **Custom Show**: pick all 6 games yourself and save lineups.
- **Practice**: play any single game.
- **Hot seat**: add up to 6 players to any show. Everyone plays the same games with their own prizes and passes the phone. Players never play against each other: totals are just compared.

## Scoring (1,000 max)
- Each pricing game: 100 (win 50, skill up to 40, flair up to 10)
- Big Wheel: points = cents (over $1.00 scores 0). 90¢+ reveals a Showcase price, 70–89¢ gives a price range.
- Showcase: accuracy up to 150, plus 50 for a Double Showcase (within 5% without going over)
- Win streak bonuses: +5, +10, +15… up to 100

## Games (12 so far)
Plinko, Clock Game, Cliff Hangers, Grocery Game, Hi Lo, Punch a Bunch, Dice Game, Lucky Seven, Range Game, Squeeze Play, Most Expensive, Double Prices.

## Tech
Plain HTML, CSS and JavaScript modules, no build step. Deploy the repo root as a static site on Vercel.

- `js/data/items.js` holds the **sample** item pool. Live Kroger and Best Buy prices will replace it later through a daily price pull; games only need items shaped like `{ id, name, price, emoji, cat, store }`.
- `js/games/` holds the pricing games. Each game exports `{ id, name, type, icon, blurb, rules, play(ctx) }` and calls `ctx.done({ won, skill, flair, line, reveal })`.
- Scores, settings and saved lineups are stored in the browser on each device.
