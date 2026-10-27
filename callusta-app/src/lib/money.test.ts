// Run: npx tsx src/lib/money.test.ts
import { formatTRY } from './money';

const cases: [number, string][] = [
  [0, '₺0'],
  [185, '₺185'],
  [4250, '₺4.250'],
  [1234567.5, '₺1.234.567,50'],
  [12.05, '₺12,05'],
  [-95, '-₺95'],
];
for (const [input, want] of cases) {
  const got = formatTRY(input);
  if (got !== want) throw new Error(`formatTRY(${input}) = ${got}, want ${want}`);
}
console.log('money ok');
