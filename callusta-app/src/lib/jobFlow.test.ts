// Run: npx tsx src/lib/jobFlow.test.ts
import { isAwaitingPriceDecision, isMatchingDone, isWorkStage } from './jobFlow';

const eq = (a: unknown, b: unknown, why: string) => { if (a !== b) throw new Error(`${why}: ${String(a)} !== ${String(b)}`); };

eq(isAwaitingPriceDecision('quoted'), true, 'quoted waits');
eq(isAwaitingPriceDecision('fleet_approval_pending'), true, 'fleet waits');
eq(isAwaitingPriceDecision('accepted'), false, 'accepted can start');
for (const s of ['requested', 'range_proposed', 'range_pending_fleet_approval', 'cancelled'] as const) eq(isMatchingDone(s), false, `${s} stays on Matching`);
for (const s of ['range_accepted', 'mechanic_en_route', 'on_site_assessment', 'quoted', 'fleet_approval_pending', 'accepted', 'repairing'] as const) eq(isMatchingDone(s), true, `${s} leaves Matching`);
eq(isWorkStage('quoted'), false, 'quoted is not work yet');
eq(isWorkStage('accepted'), true, 'accepted is work');
console.log('jobFlow ok');
