// Run: npx tsx src/lib/jobFlow.test.ts
import { isAwaitingPriceDecision } from './jobFlow';

const eq = (a: unknown, b: unknown, why: string) => { if (a !== b) throw new Error(`${why}: ${String(a)} !== ${String(b)}`); };

eq(isAwaitingPriceDecision('quoted'), true, 'quoted waits');
eq(isAwaitingPriceDecision('fleet_approval_pending'), true, 'fleet waits');
eq(isAwaitingPriceDecision('accepted'), false, 'accepted can start');
console.log('jobFlow ok');
