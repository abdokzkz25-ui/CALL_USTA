// Run: npx tsx src/lib/pushRoute.test.ts
import { canOpenNotificationJob, pushRouteForJob } from './pushRoute';

const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };

eq(pushRouteForJob('driver', 'range_proposed'), 'Matching');
eq(pushRouteForJob('driver', 'quoted'), 'Quote');
eq(pushRouteForJob('driver', 'fleet_approval_pending'), 'FleetApproval');
eq(pushRouteForJob('driver', 'accepted'), 'Tracking');
eq(pushRouteForJob('mechanic', 'range_accepted'), 'MechanicJob');
eq(pushRouteForJob('mechanic', 'accepted'), 'MechanicTracking');
eq(pushRouteForJob('mechanic', 'mechanic_en_route'), 'MechanicJob');
eq(pushRouteForJob('mechanic', 'range_pending_fleet_approval'), 'MechanicJob');
eq(pushRouteForJob('mechanic', 'quoted'), 'MechanicTracking');
eq(pushRouteForJob('mechanic', 'cancelled'), 'MechanicDashboard');
eq(pushRouteForJob('towing_company', 'accepted'), 'TowingJob');
eq(pushRouteForJob('towing_company', 'cancelled'), 'TowingJob');
eq(canOpenNotificationJob('user-1', 'user-1', true), true);
eq(canOpenNotificationJob('user-1', null, true), false);
eq(canOpenNotificationJob('user-1', 'user-2', true), false);
eq(canOpenNotificationJob('user-1', 'user-1', false), false);
console.log('pushRoute ok');
