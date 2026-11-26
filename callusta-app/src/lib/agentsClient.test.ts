// Run: npx tsx src/lib/agentsClient.test.ts
import { mergeDraft, postIntake, type IntakeDraft, type HomeForm } from './agentsClient';

// No node:assert: the app tsconfig has no Node types (same as money.test.ts).
const assert = {
  equal(a: unknown, b: unknown) { if (a !== b) throw new Error(`expected ${String(b)}, got ${String(a)}`); },
  deepEqual(a: unknown, b: unknown) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
};

const draft: IntakeDraft = {
  category: 'tire', subcategory: 'blowout', descriptionTr: 'Lastik patladı', descriptionOriginal: 'y',
  canMove: 'unknown', serviceType: 'repair', safetyFlags: [], landmark: null, truckDetails: null,
  uncertainFields: [], followUpQuestions: [], needs112: false,
};
const form: HomeForm = { description: '', selected: null, subissue: null, blockingTraffic: false, mobility: 'moves', requestType: 'repair' };

async function main() {
  // mergeDraft_keeps_typed_text
  assert.equal(mergeDraft({ ...form, description: 'x' }, draft).description, 'x\ny');
  assert.equal(mergeDraft(form, draft).description, 'y');
  const m = mergeDraft(form, draft);
  assert.equal(m.selected, 'tire');
  assert.equal(m.subissue, 'blowout');
  // unknown category keeps the driver's own pick
  assert.equal(mergeDraft({ ...form, selected: 'engine' }, { ...draft, category: null, subcategory: null }).selected, 'engine');
  // blocking traffic flag switches the toggle on, never off
  assert.equal(mergeDraft(form, { ...draft, safetyFlags: ['blocking_traffic'] }).blockingTraffic, true);
  assert.equal(mergeDraft({ ...form, blockingTraffic: true }, draft).blockingTraffic, true);
  // canMove
  assert.equal(mergeDraft(form, { ...draft, canMove: 'no' }).mobility, 'immobile');
  assert.equal(mergeDraft({ ...form, mobility: 'immobile' }, draft).mobility, 'immobile');
  assert.equal(mergeDraft(form, { ...draft, serviceType: 'tow_only' }).requestType, 'tow_only');

  // client_timeout_returns_fallback
  globalThis.fetch = (() => new Promise(() => {})) as unknown as typeof fetch;
  assert.deepEqual(await postIntake({ text: 'x', language: 'tr' }, 50), { status: 'fallback', reason: 'timeout' });
  globalThis.fetch = (() => Promise.reject(new Error('net'))) as unknown as typeof fetch;
  assert.deepEqual(await postIntake({ text: 'x', language: 'tr' }, 50), { status: 'fallback', reason: 'network' });
  globalThis.fetch = (() => Promise.resolve(new Response('{"error":"unauthorized"}', { status: 401 }))) as unknown as typeof fetch;
  assert.deepEqual(await postIntake({ text: 'x', language: 'tr' }, 50), { status: 'fallback', reason: 'network' });
  // review I-2: never overwrite what the driver picked
  const picked = mergeDraft({ ...form, selected: 'engine', subissue: 'overheating', requestType: 'tow_only' }, { ...draft, category: 'tire', subcategory: 'blowout', serviceType: 'tow_and_repair' });
  assert.equal(picked.selected, 'engine');
  assert.equal(picked.subissue, 'overheating');
  assert.equal(picked.requestType, 'tow_only');
  // AI category with no sub keeps an empty sub empty
  assert.equal(mergeDraft(form, { ...draft, subcategory: null }).subissue, null);
  console.log('agentsClient: all passed');
}
main().catch((e) => { console.error(e); throw e; });

// pickFromSpeech — usta hands-free replies
import { pickFromSpeech } from './agentsClient';
assert.equal(pickFromSpeech('İki', 3), 2);
assert.equal(pickFromSpeech(' Birinci işe bakalım.', 3), 1);
assert.equal(pickFromSpeech('üç', 3), 3);
assert.equal(pickFromSpeech('üç', 2), null); // only 2 jobs listed
assert.equal(pickFromSpeech('Geç', 3), 'skip');
assert.equal(pickFromSpeech('number two please', 3), 2);
assert.equal(pickFromSpeech('Два', 3), 2);
assert.equal(pickFromSpeech('hmm', 3), null);
console.log('pickFromSpeech ok');

import { isYes } from './agentsClient';
assert.equal(isYes('tmm'), true);
assert.equal(isYes('Evet, ekle'), true);
assert.equal(isYes('lastik patladı tamam mı bilmiyorum ama duman var'), false);
assert.equal(isYes('hayır'), false);
console.log('isYes ok');
