// Run: node scripts/test-welcome-choice.mjs  (Node 24 strips TS types natively)
import assert from 'node:assert/strict';
import { authTarget, sceneFor, ctaRoleKey } from '../src/lib/welcomeChoice.ts';

assert.equal(authTarget(null, null), null);
assert.equal(authTarget('usta', null), null);
assert.deepEqual(authTarget('driver', null), { role: 'driver' });
assert.deepEqual(authTarget('usta', 'repair'), { role: 'mechanic', offersTowing: false });
assert.deepEqual(authTarget('usta', 'tow'), { role: 'towing_company' });
assert.deepEqual(authTarget('usta', 'both'), { role: 'mechanic', offersTowing: true });
// a stale service must not leak into the driver path
assert.deepEqual(authTarget('driver', 'tow'), { role: 'driver' });

assert.equal(sceneFor(null, null), 'idle');
assert.equal(sceneFor('driver', 'both'), 'driver');
assert.equal(sceneFor('usta', null), 'repair');
assert.equal(sceneFor('usta', 'tow'), 'tow');
assert.equal(sceneFor('usta', 'both'), 'both');

assert.equal(ctaRoleKey('usta', null), null);
assert.equal(ctaRoleKey('driver', null), 'welcome.asDriver');
assert.equal(ctaRoleKey('usta', 'tow'), 'welcome.asTow');
console.log('welcomeChoice: ok');
