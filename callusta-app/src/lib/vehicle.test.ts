// Run: npx tsx src/lib/vehicle.test.ts
import { cleanVehicle, emptyVehicle, vehicleFromRow, vehicleLabel, vehicleProblem, vehicleToRow, type VehicleForm } from './vehicle';

// No node:assert: the app tsconfig has no Node types (same as money.test.ts).
const assert = {
  equal(a: unknown, b: unknown, why = '') { if (a !== b) throw new Error(`${why}: expected ${String(b)}, got ${String(a)}`); },
  deepEqual(a: unknown, b: unknown) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
};

const ok: VehicleForm = { type: 'tractor', make: 'Volvo', model: 'FH 500', year: '2018', plate: '41 ABC 105' };
const check = (patch: Partial<VehicleForm>) => vehicleProblem({ ...ok, ...patch }, 2026);

assert.equal(check({}), null);
assert.equal(vehicleProblem(emptyVehicle), 'vehicle.missing');
for (const k of ['type', 'make', 'model', 'year', 'plate'] as const) {
  assert.equal(check({ [k]: k === 'type' ? null : '  ' }), 'vehicle.missing', `${k} is required`);
}
assert.equal(check({ year: '2027' }), null, 'next model year');
for (const year of ['2028', '1949', '18', '20l8']) assert.equal(check({ year }), 'vehicle.badYear', year);
for (const plate of ['А123ВС 77', 'B-TR 4411', '12 ع 345']) assert.equal(check({ plate }), null, `foreign plate ${plate}`);
for (const plate of ['ABCDEF', '34', '34 ABC 123 <b>', '3'.repeat(20)]) assert.equal(check({ plate }), 'vehicle.badPlate', plate);

// Arabic-Indic and Persian keyboards.
assert.equal(check({ year: '٢٠١٨' }), null);
assert.equal(cleanVehicle({ ...ok, year: '۲۰۱۸', plate: ' 41  abc ۱۰۵ ' }).plate, '41 ABC 105');
assert.deepEqual(vehicleToRow({ ...ok, year: '۲۰۱۸' }), { type: 'tractor', make: 'Volvo', model: 'FH 500', year: 2018, plate: '41 ABC 105' });
assert.deepEqual(vehicleFromRow(vehicleToRow(ok)), ok);
assert.deepEqual(vehicleFromRow(null), emptyVehicle);
assert.equal(vehicleProblem(vehicleFromRow({ make: 'MAN', model: null, year: null, plate: null })), 'vehicle.missing', 'a half-filled old row is asked for again');

const t = (k: string) => k;
assert.equal(vehicleLabel({ type: 'tractor', make: 'Volvo', model: 'FH 500', year: 2018 }, t), 'Volvo FH 500 · 2018 · vehicle.types.tractor');
assert.equal(vehicleLabel({ type: null, make: 'MAN', model: null, year: null }, t), 'MAN');
assert.equal(vehicleLabel(null, t), null);
console.log('vehicle ok');
