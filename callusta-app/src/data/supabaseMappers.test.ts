// Run: npx tsx src/data/supabaseMappers.test.ts
const assert = {
  equal: (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); },
  deepEqual: (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} !== ${JSON.stringify(b)}`); },
};
import { mapJob, mapPoolJob, filterNear, mapChat, mapMechanicSelf, mapProvider, mapQuoteView, withHandoffLines } from './supabaseMappers';

const raw = { id: 'j1', driver_id: 'd', mechanic_id: 'm', towing_company_id: null, status: 'quoted', category: 'tire', subcategory: 'flat',
  description: 'x', photos: null, lat: '41.01', lng: 28.97, tow_fee: null, price_range_min: '100.50', request_type: 'repair', mobility: 'moves',
  blocking_traffic: false, released_to_towing_companies: false, released_to_towing_mechanics: false, created_at: 't' };
const job = mapJob(raw);
assert.equal(job.lat, 41.01);
assert.equal(job.price_range_min, 100.5);
assert.equal(job.tow_fee, null);
assert.deepEqual(job.photos, []);

const near = mapPoolJob({ ...raw, lat: 41.01, lng: 28.97 });
const far = mapPoolJob({ ...raw, id: 'j2', lat: 39.9, lng: 32.8 });
const noLoc = mapPoolJob({ ...raw, id: 'j3', lat: null, lng: null });
const fallback = mapPoolJob({ ...raw, id: 'j4', lat: 39.9, lng: 32.8, request_type: 'tow_and_repair', released_to_towing_companies: true });
const ids = filterNear([near, far, noLoc, fallback], { latitude: 41, longitude: 29 }, 50).map((j) => j.id);
assert.deepEqual(ids, ['j1', 'j3', 'j4']);

assert.deepEqual(mapChat([{ sender_id: 'a', text: 'hi' }, { sender_id: 'b', text: 'yo' }], 'a'), [{ from: 'me', text: 'hi' }, { from: 'them', text: 'yo' }]);

const p = mapProvider('mechanic', { full_name: 'Ali' }, { rating_avg: '4.5', services: ['tire', 'engine'], lat: 1, lng: 2 }, 'fb');
assert.deepEqual(p, { kind: 'mechanic', name: 'Ali', rating: 4.5, specialty: 'tire, engine', coord: { latitude: 1, longitude: 2 } });
assert.equal(mapProvider('towing_company', null, null, 'fb').name, 'fb');

const qv = mapQuoteView(job, { id: 'q', total: '250.00', status: 'pending', line_items: [{ key: 'labor', amount: 250 }] }, p);
assert.equal(qv.total, 250);
assert.equal(qv.mechanicName, 'Ali');

const h = withHandoffLines([{ key: 'labor', amount: 1000 }], 1000, 1000, 0.01);
assert.equal(h.total, 2010);
assert.equal(h.lineItems.length, 3);
assert.deepEqual(mapMechanicSelf('Ali', { rating_avg: '4.80', service_radius_mi: 31, mobile_capable: false, availability: true }), { name: 'Ali', rating: 4.8, radiusKm: 50, mobileCapable: false, availability: true });
assert.deepEqual(mapMechanicSelf('', null), { name: '', rating: null, radiusKm: null, mobileCapable: true, availability: false });
console.log('supabaseMappers ok');
