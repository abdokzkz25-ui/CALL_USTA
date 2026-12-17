// Which screen a signed-in person lands on. Pure, so entryRoute.test.ts covers
// it without react-native; account.ts loads the facts.
import type { Role, RootStackParamList } from '../navigation/types';
import { pushRouteForJob } from './pushRoute';
import { roleHome } from './roleRoute';

export type EntryFacts =
  | { roleChosen: false }
  | {
      roleChosen: true;
      role: Role;
      /** Drivers only: every vehicle field is on file. */
      hasVehicle: boolean;
      /** Drivers only: own truck or company driver has been answered. */
      knowsEmployment: boolean;
      openJob: { id: string; status: string } | null;
    };

type Route = { name: keyof RootStackParamList; params?: object };
/** Routes for navigation.reset(): the last one is shown, the ones before it are behind "back". */
export type Entry = { routes: Route[]; jobId: string | null };

export function entryFor(f: EntryFacts): Entry {
  if (!f.roleChosen) return { routes: [{ name: 'RolePicker' }], jobId: null };
  const home: Route = { name: roleHome(f.role) };
  if (f.role === 'driver' && !f.hasVehicle) {
    return { routes: [{ name: 'ProfileSetup', params: { role: 'driver', vehicleOnly: f.knowsEmployment } }], jobId: null };
  }
  if (!f.openJob) return { routes: [home], jobId: null };
  const name = pushRouteForJob(f.role, f.openJob.status);
  return name === home.name ? { routes: [home], jobId: null } : { routes: [home, { name }], jobId: f.openJob.id };
}

/** The job to reopen. A tow ordered for a waiting repair (related_job_id) is
 * followed through that repair, like the app does when it stays open. */
export function jobToResume<T extends { id: string; related_job_id: string | null }>(newestFirst: T[]): T | null {
  const top = newestFirst[0];
  return (top && newestFirst.find((j) => j.id === top.related_job_id)) ?? top ?? null;
}
