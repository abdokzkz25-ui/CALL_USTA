import type { JobStatus } from '../data/jobsRepository';

// Small status rules shared by screens. The database enforces the same moves
// (migration 0032); this only decides what a screen shows.

/** The price is sent and the driver or fleet manager has not decided yet. */
export const isAwaitingPriceDecision = (s: JobStatus) =>
  s === 'quoted' || s === 'fleet_approval_pending' || s === 'tow_pending_fleet_approval';
