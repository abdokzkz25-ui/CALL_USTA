// Run: npx tsx src/lib/entryRoute.test.ts
import { entryFor, jobToResume } from './entryRoute';

// No node:assert: the app tsconfig has no Node types (same as money.test.ts).
const assert = {
  equal(a: unknown, b: unknown, why = '') { if (a !== b) throw new Error(`${why}: expected ${String(b)}, got ${String(a)}`); },
  deepEqual(a: unknown, b: unknown) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
};

const driver = { roleChosen: true, role: 'driver', hasVehicle: true, knowsEmployment: true, openJob: null } as const;
const names = (e: ReturnType<typeof entryFor>) => e.routes.map((r) => r.name);

assert.deepEqual(names(entryFor({ roleChosen: false })), ['RolePicker']);
assert.deepEqual(names(entryFor(driver)), ['Home']);
assert.deepEqual(entryFor({ ...driver, hasVehicle: false }).routes, [{ name: 'ProfileSetup', params: { role: 'driver', vehicleOnly: true } }]);
assert.deepEqual(entryFor({ ...driver, hasVehicle: false, knowsEmployment: false }).routes[0].params, { role: 'driver', vehicleOnly: false });

// An open job is reopened on the right screen, with the home screen behind it.
const open = (role: 'driver' | 'mechanic' | 'towing_company', status: string) => entryFor({ ...driver, role, openJob: { id: 'j1', status } });
assert.deepEqual(open('driver', 'requested'), { routes: [{ name: 'Home' }, { name: 'Matching' }], jobId: 'j1' });
assert.deepEqual(names(open('driver', 'quoted')), ['Home', 'Quote']);
assert.deepEqual(names(open('driver', 'repairing')), ['Home', 'Tracking']);
assert.deepEqual(names(open('driver', 'fleet_approval_pending')), ['Home', 'FleetApproval']);
assert.deepEqual(names(open('mechanic', 'repairing')), ['MechanicDashboard', 'MechanicTracking']);
assert.deepEqual(names(open('towing_company', 'accepted')), ['TowingCompanyDashboard', 'TowingJob']);

// Ustas and towing companies are never asked for a vehicle.
assert.deepEqual(names(entryFor({ ...driver, role: 'mechanic', hasVehicle: false, knowsEmployment: false })), ['MechanicDashboard']);

const j = (id: string, related_job_id: string | null = null) => ({ id, related_job_id });
assert.equal(jobToResume([]), null);
assert.equal(jobToResume([j('new'), j('old')])?.id, 'new');
assert.equal(jobToResume([j('tow', 'repair'), j('repair')])?.id, 'repair', 'the waiting repair, not its tow');
assert.equal(jobToResume([j('repair', 'finished tow')])?.id, 'repair');
console.log('entryRoute ok');
