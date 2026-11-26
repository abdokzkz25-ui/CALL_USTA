// Run: npx tsx src/lib/priceStats.test.ts
import { stats, marketPrice } from './priceStats';

const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

eq(stats([1000, 2000]), null); // too little data to show a market price
eq(stats([4000, 6000, 5000]), { n: 3, low: 4500, median: 5000, high: 5500 });
eq(stats([2600, 5400, 6200, 7100, 8300, 5800])!.median, 6000);
// Demo seed: tire/blowout has enough jobs of its own; brakes/dragging falls back to the brakes category.
const tire = marketPrice('tire', 'blowout');
if (!tire || tire.n < 4 || tire.low > tire.median || tire.median > tire.high) throw new Error('tire market ' + JSON.stringify(tire));
const brakes = marketPrice('brakes', 'dragging');
if (!brakes || brakes.n < 4) throw new Error('brakes fallback ' + JSON.stringify(brakes));
eq(marketPrice(null), null);
console.log('priceStats: all passed', tire, brakes);
