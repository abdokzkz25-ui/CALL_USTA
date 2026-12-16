import type { Role } from '../navigation/types';

// Roles the app has flows for. fleet_manager/support/admin use the web backoffice.
export const appRoles: Role[] = ['driver', 'mechanic', 'towing_company'];

export const roleHome = (role: Role) =>
  role === 'driver' ? 'Home' : role === 'mechanic' ? 'MechanicDashboard' : 'TowingCompanyDashboard';

export const isAppRole = (r: unknown): r is Role => appRoles.includes(r as Role);
