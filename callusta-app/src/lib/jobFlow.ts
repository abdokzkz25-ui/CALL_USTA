import type { JobStatus } from '../data/jobsRepository';

// Small status rules shared by screens. The database enforces the same moves
// (migration 0032); this only decides what a screen shows.

/** The driver's matching screen is finished: a provider has the job and the
 * price range is settled (by the driver, the fleet manager, or not needed). */
export const isMatchingDone = (s: JobStatus) =>
  s === 'range_accepted' || s === 'awaiting_tow_for_repair' || s === 'mechanic_en_route' || s === 'on_site_assessment' ||
  isAwaitingPriceDecision(s) || isWorkStage(s);

/** The price is accepted: the driver follows the work on Tracking. */
export const isWorkStage = (s: JobStatus) => s === 'accepted' || s === 'repairing' || s === 'completed';

/** The price is sent and the driver or fleet manager has not decided yet. */
export const isAwaitingPriceDecision = (s: JobStatus) =>
  s === 'quoted' || s === 'fleet_approval_pending' || s === 'tow_pending_fleet_approval';
