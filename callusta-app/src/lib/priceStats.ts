// Market price reference for the usta (agents research #4 "quote sanity"):
// plain statistics over accepted quotes of the same fault, never a model.
// Shown as an anonymous range from all ustas — no single competitor's price,
// so it informs without being price signalling.
import { db } from '../data/demoDb';

export type PriceStats = { n: number; low: number; median: number; high: number };

const MIN_JOBS = 3;
const round50 = (v: number) => Math.round(v / 50) * 50;

/** p25 / median / p75 of the totals, or null below MIN_JOBS (too little data to say). */
export function stats(totals: number[]): PriceStats | null {
  if (totals.length < MIN_JOBS) return null;
  const v = [...totals].sort((a, b) => a - b);
  const q = (p: number) => {
    const i = (v.length - 1) * p;
    const lo = Math.floor(i);
    return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo);
  };
  return { n: v.length, low: round50(q(0.25)), median: round50(q(0.5)), high: round50(q(0.75)) };
}

/** Same subcategory if there's enough data, else the whole category. */
export function marketPrice(category: string | null, subcategory?: string | null): PriceStats | null {
  if (!category) return null;
  const totalsFor = (sub?: string | null) =>
    db.jobs
      .filter((j) => j.status === 'completed' && j.category === category && (!sub || j.subcategory === sub))
      .map((j) => db.quotes.find((q) => q.job_id === j.id && q.status === 'accepted')?.total)
      .filter((x): x is number => typeof x === 'number');
  return (subcategory && stats(totalsFor(subcategory))) || stats(totalsFor());
}
