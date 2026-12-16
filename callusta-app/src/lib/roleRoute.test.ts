// Run: npx tsx src/lib/roleRoute.test.ts
import { roleHome, isAppRole } from './roleRoute';

const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };

eq(roleHome('driver'), 'Home');
eq(roleHome('mechanic'), 'MechanicDashboard');
eq(roleHome('towing_company'), 'TowingCompanyDashboard');
eq(isAppRole('fleet_manager'), false);
eq(isAppRole('driver'), true);
console.log('roleRoute ok');
