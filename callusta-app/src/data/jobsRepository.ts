// ADR-4 (docs/architecture/SAD.md): every external dependency sits behind an interface.
// DEMO MODE: the Supabase implementations that used to live here are
// replaced by in-memory ones backed by ./demoDb.ts — same interfaces, same
// row shapes, so screens don't know the difference. demoDb's
// simulateCounterparty() plays whoever is on the other end of a job
// (mechanic/tow company for a driver, driver/fleet manager for a
// provider), so the whole flow can be walked through on one phone.
// Payments stay mocked exactly as before (no charge/payout exists).

import { IssueCategoryId } from './issues';
import { currentRequest, resetCurrentRequest, driverCoord, paymentState, Coord, LineItem, ChatMessage, FinishedJob, demoEarnings, demoRepairHistory, handoffTravelFee, diagnosticHandoffRate, PaymentMethod } from './fixtures';
import { haversineKm } from '../lib/geo';
import type { JobVehicle } from '../lib/vehicle';
import { getCurrentRole, getProfile, requireUserId } from '../lib/demoAuth';
import { supabase } from '../lib/supabase';
import { liveUserId } from '../lib/liveUser';
import { createSupabaseRepositories } from './supabaseRepositories';
import { db, findJob, updateJob, latestQuote, insertQuote, baseJob, newId, nowIso, simulateCounterparty, createFollowupRepairJob } from './demoDb';

export type JobStatus =
  | 'requested'
  | 'no_mechanic_available'
  | 'range_proposed'
  | 'range_pending_fleet_approval'
  | 'range_accepted'
  // ADR-12/§7.3's priority-2 fallback (migration 0020) — a sight-unseen
  // range was accepted, but the mechanic isn't traveling: a tow is
  // delivering the truck to them instead. Sits between range_accepted and
  // on_site_assessment, replacing mechanic_en_route for this one case.
  | 'awaiting_tow_for_repair'
  | 'mechanic_en_route'
  | 'on_site_assessment'
  | 'quoted'
  | 'fleet_approval_pending'
  | 'tow_pending_fleet_approval'
  | 'accepted'
  | 'repairing'
  | 'completed'
  | 'cancelled';

export type RepairLocation = 'mobile' | 'shop';
// docs/callusta-complete-job-workflow.md §13/§14 — a fleet manager or a
// towing company can now be the party at fault for a cancellation, not
// just the driver/mechanic/system this project already had.
export type CancelledBy = 'driver' | 'mechanic' | 'system' | 'fleet_manager' | 'towing_company';
export type PriceRange = { min: number; max: number; comment: string };

// §2/§7 — captured once at request creation, drives which dispatch pool
// a job enters. 'moves' + 'repair' is every job this project handled
// before this pass; the other combinations are new.
export type JobMobility = 'moves' | 'immobile';
export type JobRequestType = 'repair' | 'tow_only' | 'tow_and_repair';

export type JobRow = {
  id: string;
  driver_id: string;
  mechanic_id: string | null;
  towing_company_id: string | null;
  status: JobStatus;
  category: IssueCategoryId | null;
  subcategory: string | null;
  description: string | null;
  // The driver's vehicle when they asked for help. Never holds the plate: that
  // is read with getVehiclePlate() once the job is claimed.
  vehicle_id?: string | null;
  vehicle?: JobVehicle | null;
  // Yol Asistanı (agents spec §5.1): Turkish summary for the usta + safety
  // flags. Empty on every job made without the assistant.
  description_tr?: string | null;
  safety_flags?: string[];
  photos: string[];
  videos: string[];
  blocking_traffic: boolean;
  lat: number | null;
  lng: number | null;
  repair_location: RepairLocation | null;
  tow_partner: string | null;
  tow_fee: number | null;
  fleet_id: string | null;
  cancel_reason: string | null;
  cancelled_by: CancelledBy | null;
  price_range_min: number | null;
  price_range_max: number | null;
  range_comment: string | null;
  range_accepted_at: string | null;
  mobility: JobMobility;
  request_type: JobRequestType;
  released_to_towing_companies: boolean;
  // ADR-12/§7.2/§23 — tow-only's own fallback flag, separate from
  // released_to_towing_companies (which is already true for tow_only from
  // creation): true once the towing-company pool has also given up and
  // the job opens to towing-capable mechanics.
  released_to_towing_mechanics: boolean;
  related_job_id: string | null;
  warranty_expires_at: string | null;
  // ADR-12 (Sep 8) — real tow destination. Driver-entered for tow_only at
  // request time; derived from the assigned mechanic's shop_address once
  // one is assigned for tow_and_repair (§7.3/§7.6). dropoff_lat/lng are
  // null when a driver-typed address was never geocoded (no geocoding
  // service wired — §7.6's distance/time estimate degrades gracefully to
  // "address only" in that case) or before a mechanic is assigned.
  dropoff_address: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  // ADR-12/§7.4 (Sep 8, second pass) — the no-shop handoff: once released
  // to the sight-unseen pool, jobs.mechanic_id moves on to whichever
  // shop-based mechanic claims it, so the original on-site mechanic (owed
  // a travel fee + diagnostic-handoff cut, §7.4) is remembered here.
  // handoff_notes carries their actual on-site findings forward to
  // whoever picks it up — real information, not a cold sight-unseen guess.
  handoff_mechanic_id: string | null;
  handoff_notes: string | null;
  // §13.4/§21 — fleet-manager approval audit trail. Nothing in callusta-app
  // writes range_approved_by/quote_approved_by/tow_approved_by yet (that's
  // a callusta-backoffice action, migration 0011) — read-only here, used to
  // show the driver who/when a gate was decided.
  range_approved_by: string | null;
  range_decided_at: string | null;
  quote_approved_by: string | null;
  quote_decided_at: string | null;
  tow_approved_by: string | null;
  tow_decided_at: string | null;
  fleet_decision_reason: string | null;
  // §23 (docs/callusta-complete-job-workflow.md) — silent server-side clock,
  // no countdown ever shown to the fleet manager. Set when a job enters
  // any of the three pending-fleet statuses; read by the driver's own
  // screen to decide when to offer "notify again."
  fleet_pending_since: string | null;
  fleet_escalated_at: string | null;
  created_at: string;
  updated_at: string;
};

type QuoteRowRaw = {
  id: string;
  job_id: string;
  mechanic_id: string | null;
  towing_company_id: string | null;
  line_items: LineItem[];
  total: number;
  status: 'pending' | 'accepted' | 'declined' | 'negotiating';
  created_at: string;
};

export type OpenPoolJob = Pick<
  JobRow,
  | 'id'
  | 'category'
  | 'subcategory'
  | 'description'
  | 'blocking_traffic'
  | 'lat'
  | 'lng'
  | 'created_at'
  | 'request_type'
  | 'mobility'
  | 'released_to_towing_companies'
  | 'released_to_towing_mechanics'
  | 'vehicle'
>;

/** §13 — a fleet-sponsored job's gates route to the fleet manager instead
 * of whoever would otherwise self-approve; reads jobs.fleet_id fresh
 * rather than trusting a caller-supplied flag, since this is a real
 * approval-routing decision, not a display concern. `fleetPendingSince`
 * is the silent §23 escalation clock — set only when actually entering a
 * fleet-gated status, so the caller can spread it straight into the same
 * UPDATE that sets the status itself. */
// §23 — the actual timeout threshold. Same value for all three gates
// (range/firm-price/tow), matching the "no exceptions" simplicity already
// chosen for the approval rule itself, not a per-gate tuning knob.
export const FLEET_PENDING_TIMEOUT_MS = 15 * 60 * 1000;

/** §23 — client-computed, since there's no server-pushed reminder: true
 * once a fleet-gated job has been sitting long enough that the driver
 * should be offered "notify again" instead of just waiting silently. */
export function isFleetPendingOverdue(fleetPendingSince: string | null): boolean {
  if (!fleetPendingSince) return false;
  return Date.now() - new Date(fleetPendingSince).getTime() > FLEET_PENDING_TIMEOUT_MS;
}

// ADR-12/§7.2/§7.3/§23 — same "silent client-computed clock" pattern as
// FLEET_PENDING_TIMEOUT_MS above, standing in for the dispatch-broadcast
// Edge Function this project still doesn't have (§technical-blueprint §8):
// nothing server-side ever flips released_to_towing_companies/
// released_to_towing_mechanics on its own, so whichever screen is
// actually open (MatchingScreen) is what notices a pool has gone cold
// and releases the job to its fallback — same self-service shape as a
// driver's own "notify again" button, just automatic instead of a tap.
export const TOW_POOL_TIMEOUT_MS = 3 * 60 * 1000;

function fleetGatedStatus(
  jobId: string,
  fleetStatus: JobStatus,
  soloStatus: JobStatus
): { status: JobStatus; fleet_pending_since: string | null } {
  const isFleet = !!findJob(jobId)?.fleet_id;
  return { status: isFleet ? fleetStatus : soloStatus, fleet_pending_since: isFleet ? nowIso() : null };
}

// Single active job per signed-in session — same pattern as fixtures.ts's
// currentRequest/activeQuote (mutable module state, no route-param
// threading, no global-state package per the "no additional packages"
// constraint). A real multi-job-at-once product is out of V1 scope either
// way (SAD §4). Not persisted across app restarts yet — a cold relaunch
// mid-job currently loses track of it; worth an AsyncStorage line item
// later, not blocking for a first real pass.
let activeJobId: string | null = null;
export function getActiveJobId() {
  return activeJobId;
}

// P2-03: when Supabase is configured the repositories below always hit real
// tables under RLS — never the in-memory demo, even with no session (a
// signed-out call throws 'Not signed in' from the live repo instead of silently
// writing to demo data). Without env (demo-only build) the demo runs unchanged.
const live = supabase
  ? createSupabaseRepositories(supabase, liveUserId, { get: () => activeJobId, set: (id) => { activeJobId = id; } })
  : null;
const isLive = () => !!live;
function route<T extends object>(demo: T, real: T | undefined): T {
  return new Proxy(demo, {
    get(t, k) {
      const src = (isLive() ? real : t) as any;
      const v = src[k];
      return typeof v === 'function' ? v.bind(src) : v;
    },
  });
}

/** §7.3/§7.5 — after a tow_and_repair job's tow leg completes and a new
 * repair job has been auto-created (create_followup_repair_job, migration
 * 0016/0017), the driver's app needs to start tracking that new job
 * instead of the one that just finished. Exported for TrackingScreen. */
export function switchActiveJobTo(jobId: string | null) {
  activeJobId = jobId;
}

/** Finds the auto-created follow-up job for a completed tow_and_repair
 * job, if one exists yet — null rather than throwing; callers poll. */
export async function getFollowUpJob(originalJobId: string): Promise<JobRow | null> {
  if (isLive()) return live!.getFollowUpJob(originalJobId);
  return db.jobs.find((j) => j.related_job_id === originalJobId) ?? null;
}

/** §7.3/§7.5 — in demo mode only the tow_and_repair follow-up exists
 * (createFollowupRepairJob); the priority-2 "tow delivers to a remote
 * estimator" path advances the waiting repair job straight to on-site
 * assessment, standing in for migration 0020's RPC. */
function advanceLinkedJobsAfterCompletion(jobId: string): void {
  const job = findJob(jobId);
  if (job?.request_type === 'tow_and_repair') {
    createFollowupRepairJob(jobId);
  } else if (job?.request_type === 'tow_only' && job.related_job_id) {
    updateJob(job.related_job_id, { status: 'on_site_assessment' }, (j) => j.status === 'awaiting_tow_for_repair');
  }
}

/** Work (repair or transport) starts only once the price is accepted — same rule as migration 0032. */
function startWork(): void {
  if (!activeJobId) return;
  if (!updateJob(activeJobId, { status: 'repairing' }, (j) => j.status === 'accepted' || j.status === 'repairing')) {
    throw new Error('The price has not been accepted yet');
  }
}

// A mechanic tapping an open-pool card on MechanicDashboard is only
// *previewing* a job — claiming (and becoming activeJobId) happens when
// they actually tap Accept on MechanicJob, same two-step shape the
// existing screen already has. Separate from activeJobId so declining a
// preview never touches a job nobody's claimed yet.
let previewJobId: string | null = null;
export function setPreviewJobId(id: string | null) {
  previewJobId = id;
}
export function getPreviewJobId() {
  return previewJobId;
}

/** Reads a job and lets the simulated counterparty take its turn first.
 * Returns a copy, like a database read: demoDb changes rows in place, and
 * React skips a re-render when setState gets the same object again. */
function fetchJob(jobId: string): JobRow | null {
  const job = simulateCounterparty(findJob(jobId), getCurrentRole());
  return job && { ...job };
}

/** Demo mode has no media storage — the local device URI picked on Home
 * is stored on the job as-is, and only displays on the same device. */
export async function getJobMediaUrls(job: JobRow): Promise<{ photoUrl: string | null; videoUrl: string | null }> {
  if (isLive()) return live!.getJobMediaUrls(job);
  return { photoUrl: job.photos[0] ?? null, videoUrl: job.videos[0] ?? null };
}

/** The plate, for the provider who has the job. Null for anyone else (RLS). */
export async function getVehiclePlate(job: JobRow): Promise<string | null> {
  if (isLive()) return live!.getVehiclePlate(job);
  return db.vehicles.find((v) => v.id === job.vehicle_id)?.plate ?? null;
}

export type MatchedMechanic = { name: string; rating: number | null; specialty: string; coord: Coord | null };
// §7 — a matched provider on a tow job is a towing company, not a
// mechanic; no `specialty`/live location for it yet.
export type MatchedProvider = { kind: 'mechanic' | 'towing_company'; name: string; rating: number | null; specialty: string; coord: Coord | null };

function fetchMechanicInfo(mechanicId: string): MatchedMechanic {
  const mp = db.mechanic_profiles.find((m) => m.id === mechanicId);
  return {
    name: getProfile(mechanicId)?.full_name || 'Your mechanic',
    rating: mp?.rating_avg ?? null,
    specialty: (mp?.services ?? []).join(', '),
    coord: mp?.lat != null && mp?.lng != null ? { latitude: mp.lat, longitude: mp.lng } : null,
  };
}

function fetchTowingCompanyInfo(towingCompanyId: string): MatchedMechanic {
  return { name: getProfile(towingCompanyId)?.full_name || 'Your tow provider', rating: null, specialty: '', coord: null };
}

function fetchProviderInfo(job: JobRow): MatchedProvider | null {
  if (job.mechanic_id) return { kind: 'mechanic', ...fetchMechanicInfo(job.mechanic_id) };
  if (job.towing_company_id) return { kind: 'towing_company', ...fetchTowingCompanyInfo(job.towing_company_id) };
  return null;
}

// ============================================================
// Driver-side
// ============================================================

export type QuoteView = {
  quoteId: string;
  mechanicId: string | null;
  towingCompanyId: string | null;
  mechanicName: string;
  mechanicRating: number | null;
  mechanicSpecialty: string;
  categoryId: IssueCategoryId | null;
  subissueId: string | null;
  description: string;
  lineItems: LineItem[];
  total: number;
  status: QuoteRowRaw['status'];
};

export interface JobsRepository {
  /** Creates the real job row from what was captured on Home (currentRequest,
   * including the new mobility/requestType fields — §2) and enters the
   * broadcast pool (status: 'requested' — visible to whichever pool
   * request_type/mobility route it to, RLS-gated, §21). */
  requestHelp(): Promise<{ jobId: string }>;
  /** One-shot fetch of the active job's current row — screens poll this
   * instead of a Realtime subscription (no `supabase_realtime` publication
   * confirmed enabled on these tables yet; polling needs zero extra infra). */
  getJob(): Promise<JobRow | null>;
  /** Mechanic's name/rating/specialty as soon as one has claimed the job —
   * before there's a quote to read it off of (Matching screen). Repair
   * jobs only — a tow job's matched party may be a towing company, which
   * this never returns; use getMatchedProvider() for anything tow-related. */
  getMatchedMechanic(): Promise<MatchedMechanic | null>;
  /** Provider-agnostic version of getMatchedMechanic() — resolves whichever
   * of mechanic_id/towing_company_id is set on the active job (§7/§19). */
  getMatchedProvider(): Promise<MatchedProvider | null>;
  /** ADR-10 range gate: accept the mechanic's disclosed range, clearing
   * them to travel (status → `range_accepted`). Independent driver only —
   * a fleet-sponsored job's range gate is decided by the fleet manager in
   * callusta-backoffice (§13); calling this on a job whose status is
   * `range_pending_fleet_approval` is a no-op (guarded, not silently wrong). */
  acceptRange(): Promise<void>;
  /** Declines the disclosed range — nothing owed on either side yet
   * (docs/callusta-pricing-cancellation-dispute-policy.md §4), the mechanic
   * never travelled. Same independent-driver-only scope as acceptRange(). */
  declineRange(reasonKey: string | null): Promise<void>;
  /** §23 — call once the driver's screen decides the silent fleet_pending_since
   * clock has run out (no server-pushed reminder, this is client-computed on
   * whatever poll interval the calling screen already uses). Marks
   * fleet_escalated_at so the fleet manager's dashboard can alert on it —
   * a no-op if the job isn't actually at one of the three pending-fleet
   * gates, so a stale button tap can't do anything odd. */
  escalateFleetApproval(): Promise<void>;
  /** ADR-12/§7.2/§7.3/§23 — same "no dispatch-broadcast Edge Function"
   * situation as escalateFleetApproval: nothing server-side ever notices a
   * pool has gone cold, so whichever screen is open does it. Releases an
   * unclaimed tow_and_repair job from priority-1 (towing-capable
   * mechanics) to the sight-unseen fallback pool, or an unclaimed tow_only
   * job from the towing-company pool to towing-capable mechanics, once
   * TOW_POOL_TIMEOUT_MS has passed with nobody claiming. A no-op for every
   * other case (already claimed, wrong request_type, not stale yet) —
   * safe to call on every poll tick rather than gating the call site. */
  releaseTowJobToFallbackIfStale(job: JobRow): Promise<void>;
  /** ADR-12/§7.3's priority-2 fallback: once a sight-unseen mechanic's
   * range has been accepted (by the driver here, or a fleet manager via
   * approveFleetJob in callusta-backoffice), this actually dispatches the
   * tow that delivers the truck to that mechanic's shop
   * (create_tow_for_remote_estimate, migration 0020) — a no-op for every
   * job that isn't sitting in exactly that state. acceptRange() below
   * calls this automatically; exposed separately so callusta-backoffice's
   * equivalent fleet-manager approval path can call the same RPC. */
  confirmTowForRemoteEstimate(jobId: string): Promise<void>;
  /** Fetches the active job's quote (repair firm price OR a tow price —
   * §7.5, always a separate `quotes` row per job) once one exists. */
  getQuote(): Promise<QuoteView | null>;
  acceptQuote(): Promise<void>;
  declineQuote(reasonKey: string | null): Promise<void>;
  getChatMessages(): Promise<ChatMessage[]>;
  sendChatMessage(text: string): Promise<void>;
  /** Records how the job is settled (cash or fleet bill). No money moves through the app. */
  pay(method: PaymentMethod): Promise<void>;
  cancelJob(reasonKey: string | null): Promise<void>;
  /** Closes a real gap flagged in docs/callusta-technical-blueprint.md §3.1 —
   * `reviews` had RLS but nothing wrote to it. Clears the active job after,
   * same as the old resetActiveQuote/resetCurrentRequest call on Invoice. */
  submitReview(rating: number, comment: string | null): Promise<void>;
  /** This driver's completed jobs, newest first. */
  listHistory(): Promise<FinishedJob[]>;
}

const OPEN_POOL_FIELDS = (j: JobRow): OpenPoolJob => ({
  id: j.id,
  category: j.category,
  subcategory: j.subcategory,
  description: j.description,
  blocking_traffic: j.blocking_traffic,
  lat: j.lat,
  lng: j.lng,
  created_at: j.created_at,
  request_type: j.request_type,
  mobility: j.mobility,
  released_to_towing_companies: j.released_to_towing_companies,
  released_to_towing_mechanics: j.released_to_towing_mechanics,
  vehicle: j.vehicle,
});

class DemoJobsRepository implements JobsRepository {
  async requestHelp() {
    const driverId = requireUserId();
    // Snapshotted at request time — a later change to the driver's fleet
    // link shouldn't retroactively change who approves an existing job.
    const isTow = currentRequest.requestType !== 'repair';
    const job = baseJob({
      driver_id: driverId,
      fleet_id: getProfile(driverId)?.fleet_id ?? null,
      category: isTow ? null : currentRequest.categoryId,
      subcategory: isTow ? null : currentRequest.subissueId,
      description: currentRequest.description || null,
      description_tr: currentRequest.descriptionTr ?? null,
      safety_flags: currentRequest.safetyFlags ?? [],
      blocking_traffic: currentRequest.blockingTraffic,
      mobility: currentRequest.mobility,
      request_type: currentRequest.requestType,
      released_to_towing_companies: currentRequest.requestType === 'tow_only',
      lat: driverCoord.latitude,
      lng: driverCoord.longitude,
      dropoff_address: currentRequest.requestType === 'tow_only' ? currentRequest.dropoffAddress || null : null,
      photos: currentRequest.photoUri ? [currentRequest.photoUri] : [],
      videos: currentRequest.videoUri ? [currentRequest.videoUri] : [],
    });
    db.jobs.push(job);
    activeJobId = job.id;
    return { jobId: job.id };
  }

  async getJob() {
    if (!activeJobId) return null;
    return fetchJob(activeJobId);
  }

  async getMatchedMechanic() {
    if (!activeJobId) return null;
    const job = fetchJob(activeJobId);
    if (!job?.mechanic_id) return null;
    return fetchMechanicInfo(job.mechanic_id);
  }

  async getMatchedProvider() {
    if (!activeJobId) return null;
    const job = fetchJob(activeJobId);
    return job ? fetchProviderInfo(job) : null;
  }

  async getQuote(): Promise<QuoteView | null> {
    if (!activeJobId) return null;
    const job = fetchJob(activeJobId);
    if (!job) return null;
    const q = latestQuote(activeJobId);
    const provider = fetchProviderInfo(job);
    if (!q || !provider) return null;
    return {
      quoteId: q.id,
      mechanicId: job.mechanic_id,
      towingCompanyId: job.towing_company_id,
      mechanicName: provider.name,
      mechanicRating: provider.rating,
      mechanicSpecialty: provider.specialty,
      categoryId: job.category,
      subissueId: job.subcategory,
      description: job.description ?? '',
      lineItems: q.line_items,
      total: q.total,
      status: q.status,
    };
  }

  async acceptRange() {
    if (!activeJobId) return;
    const job = updateJob(activeJobId, { status: 'range_accepted', range_accepted_at: nowIso() }, (j) => j.status === 'range_proposed');
    // ADR-12/§7.3 — a sight-unseen range on a released tow_and_repair job
    // dispatches the tow that brings the truck to the estimator's shop.
    if (job?.request_type === 'tow_and_repair' && job.released_to_towing_companies) {
      await this.confirmTowForRemoteEstimate(job.id);
    }
  }

  /** In-memory version of migration 0020's create_tow_for_remote_estimate. */
  async confirmTowForRemoteEstimate(jobId: string) {
    const repair = updateJob(jobId, { status: 'awaiting_tow_for_repair' }, (j) => j.status === 'range_accepted');
    if (!repair) return;
    const shop = db.mechanic_profiles.find((m) => m.id === repair.mechanic_id);
    db.jobs.push(
      baseJob({
        driver_id: repair.driver_id,
        fleet_id: repair.fleet_id,
        request_type: 'tow_only',
        mobility: 'immobile',
        released_to_towing_companies: true,
        related_job_id: repair.id,
        lat: repair.lat,
        lng: repair.lng,
        dropoff_address: shop?.shop_address ?? null,
        dropoff_lat: shop?.shop_lat ?? null,
        dropoff_lng: shop?.shop_lng ?? null,
      }),
    );
  }

  async releaseTowJobToFallbackIfStale(job: JobRow) {
    const stale = Date.now() - new Date(job.created_at).getTime() > TOW_POOL_TIMEOUT_MS;
    if (!stale || job.status !== 'requested') return;
    if (job.request_type === 'tow_and_repair' && !job.mechanic_id && !job.released_to_towing_companies) {
      updateJob(job.id, { released_to_towing_companies: true }, (j) => j.status === 'requested' && !j.mechanic_id);
    } else if (job.request_type === 'tow_only' && !job.towing_company_id && !job.mechanic_id && !job.released_to_towing_mechanics) {
      updateJob(job.id, { released_to_towing_mechanics: true }, (j) => j.status === 'requested' && !j.towing_company_id && !j.mechanic_id);
    }
  }

  async declineRange(reasonKey: string | null) {
    if (!activeJobId) return;
    updateJob(activeJobId, { status: 'cancelled', cancel_reason: reasonKey, cancelled_by: 'driver' }, (j) => j.status === 'range_proposed');
    activeJobId = null;
    resetCurrentRequest();
  }

  async escalateFleetApproval() {
    if (!activeJobId) return;
    updateJob(activeJobId, { fleet_escalated_at: nowIso() }, (j) =>
      ['range_pending_fleet_approval', 'fleet_approval_pending', 'tow_pending_fleet_approval'].includes(j.status)
    );
  }

  async acceptQuote() {
    if (!activeJobId) return;
    const q = latestQuote(activeJobId);
    if (!q) return;
    const job = updateJob(activeJobId, { status: 'accepted' }, (j) => j.status === 'quoted');
    if (job) q.status = 'accepted';
  }

  async declineQuote(reasonKey: string | null) {
    if (!activeJobId) return;
    const q = latestQuote(activeJobId);
    const job = updateJob(activeJobId, { status: 'cancelled', cancel_reason: reasonKey, cancelled_by: 'driver' }, (j) => j.status === 'quoted');
    if (job && q) q.status = 'declined';
  }

  async getChatMessages(): Promise<ChatMessage[]> {
    if (!activeJobId) return [];
    const userId = requireUserId();
    return db.chat_messages
      .filter((m) => m.job_id === activeJobId)
      .map((m) => ({ from: m.sender_id === userId ? 'me' : 'them', text: m.text }));
  }

  async sendChatMessage(text: string) {
    if (!activeJobId || !text.trim()) return;
    db.chat_messages.push({ id: newId('msg'), job_id: activeJobId, sender_id: requireUserId(), text: text.trim(), created_at: nowIso() });
  }

  async pay(method: PaymentMethod) {
    paymentState.method = method;
  }

  async cancelJob(reasonKey: string | null) {
    if (activeJobId) {
      updateJob(activeJobId, { status: 'cancelled', cancel_reason: reasonKey, cancelled_by: 'driver' });
    }
    activeJobId = null;
    resetCurrentRequest();
  }

  async submitReview(rating: number, comment: string | null) {
    if (activeJobId) {
      db.reviews.push({ id: newId('review'), job_id: activeJobId, author_id: requireUserId(), rating, comment });
    }
    activeJobId = null;
    resetCurrentRequest();
  }

  async listHistory() {
    return demoRepairHistory;
  }
}

export const jobsRepository: JobsRepository = route(new DemoJobsRepository(), live?.driver);


// ============================================================
// Mechanic-side — never went through an interface at all before this
// pass (MechanicDashboard/Job/Tracking read fixtures.ts directly).
// ============================================================

export type MechanicSelf = { name: string; rating: number | null; radiusKm: number | null; mobileCapable: boolean; availability: boolean };

export interface MechanicRepository {
  /** The signed-in mechanic's own header data for the dashboard. */
  getMyProfile(): Promise<MechanicSelf | null>;
  getAvailability(): Promise<boolean>;
  setAvailability(available: boolean): Promise<void>;
  /** Real device position (migration 0008) — `MechanicDashboard` pings
   * this on a timer while available, so a matched driver can see where
   * their mechanic actually is (`MatchedMechanic.coord`). */
  updateMyLocation(coord: Coord): Promise<void>;
  /** The real open broadcast pool (SAD ADR-5: nearest-available, first-
   * accept — not a driver-picked list). RLS already scopes this to jobs
   * with status='requested' and mechanic_id null, verified-mechanic-only.
   * When `nearFrom` is given, filtered client-side to `radiusKm` of it —
   * simple haversine, not a PostGIS query (ADR-5: not an optimization
   * engine); omit it (no location permission yet) to see the whole pool. */
  listOpenPool(nearFrom?: { coord: Coord; radiusKm: number }): Promise<OpenPoolJob[]>;
  /** Fetches one open-pool job's full detail for the pre-claim preview
   * (MechanicJob's 'request' stage) — still readable via the "mechanic
   * reads open pool" RLS policy since it's not claimed yet. */
  getPreviewJob(jobId: string): Promise<JobRow | null>;
  /** This mechanic's own shop on file (null fields if none) — decides
   * whether "needs shop" on MechanicJob is a tow to here or a handoff. */
  getOwnShop(): Promise<{ address: string | null; lat: number | null; lng: number | null } | null>;
  /** ADR-10: claiming a job now requires disclosing a price range +
   * reasoning in the same step (status → `range_proposed`, or
   * `range_pending_fleet_approval` for a fleet-sponsored job, §13) — a
   * mechanic can't claim without one. `repair` jobs only — a
   * `tow_and_repair` job is claimed via claimAndQuoteTowJob() instead
   * (§7.3, no range stage). Returns false if someone else claimed it first. */
  claimJob(jobId: string, range: PriceRange): Promise<boolean>;
  /** §7.3 — a towing-capable mechanic (mechanic_profiles.offers_towing)
   * claims a `tow_and_repair` job and submits its firm tow price in one
   * step (no range/assessment stage, mirroring §7.2's tow-only flow).
   * Returns false if someone else claimed it first. */
  claimAndQuoteTowJob(jobId: string, lineItems: LineItem[], total: number): Promise<boolean>;
  /** ADR-12/§7.3's priority-2 fallback: a shop-based mechanic
   * (mechanic_profiles.shop_address set) claims a `tow_and_repair` job
   * that's already exhausted priority-1 and discloses a sight-unseen
   * range from the submitted photos/video/description — same shape as
   * claimJob(), just against the fallback pool instead of the plain
   * open pool, and this mechanic never travels (the truck does, once the
   * range is accepted — acceptRange() auto-dispatches that tow). Returns
   * false if someone else claimed it first. */
  claimRemoteEstimate(jobId: string, range: PriceRange): Promise<boolean>;
  /** ADR-12/§7.2's tow-only fallback: a towing-capable mechanic claims a
   * `tow_only` job once the towing-company pool has given up
   * (released_to_towing_mechanics) — same firm-price shape as
   * claimAndQuoteTowJob(), just against tow_only instead of
   * tow_and_repair, and this mechanic does NOT continue into a repair
   * afterward (the driver only ever asked for a tow). */
  claimAndQuoteFallbackTow(jobId: string, lineItems: LineItem[], total: number): Promise<boolean>;
  getJob(): Promise<JobRow | null>;
  /** This mechanic's unfinished jobs, newest first: a follow-up repair after
   * a tow, or a job left open when the app was closed. */
  listMyJobs(): Promise<JobRow[]>;
  /** The last jobs this mechanic completed, with what they earned. */
  listRecentEarnings(): Promise<FinishedJob[]>;
  /** Bookkeeping write once the driver has accepted the range (job status
   * already `range_accepted`) — no new UI wait beyond that, same as the
   * rest of this screen's pre-existing on-site-assessment sequencing. */
  advanceToEnRoute(): Promise<void>;
  /** ADR-12/§7.4 (Sep 8, second pass) — the DB's `on_site_assessment`
   * status was, until now, only ever written as a side effect of
   * setRepairLocation() (mobile/shop). The no-shop handoff branch never
   * calls that (it doesn't set a repair_location at all — the job is
   * being released, not repaired here), so it needs this status written
   * explicitly before release_to_shop_handoff() can run (that RPC
   * requires status = 'on_site_assessment', matching every other real
   * assessment). Safe to leave the mobile/shop branches as they are;
   * this is additive, not a replacement for that existing write. */
  beginOnSiteAssessment(): Promise<void>;
  /** §6/§7.4 — "needs shop", discovered on-site. Still the simple
   * free-text tow_partner/tow_fee write this project already had (not a
   * fixture anymore — the mechanic types who/what it actually cost,
   * §7.1's Model A) rather than a real dispatch into the towing-company
   * pool. §7.4's fuller design (auto-dispatching this to towing companies
   * the way §7.3's fallback does) is real, separate follow-up work, not
   * built here — flagged rather than half-implemented under a misleading
   * name. */
  setRepairLocation(location: RepairLocation, tow?: { partner: string; fee: number }): Promise<void>;
  /** ADR-12/§7.4's no-shop handoff (Sep 8, second pass) — for a mechanic
   * with no shop_address on file: releases the active job into §7.3's
   * existing sight-unseen pool (release_to_shop_handoff, migration 0022)
   * instead of the old tow_partner/tow_fee fixture write above, carrying
   * `notes` (this mechanic's actual on-site findings) forward to whoever
   * claims it. Throws if this mechanic actually has a shop on file — that
   * case uses setRepairLocation('shop', ...) above instead (still the old
   * fixture, unbuilt real dispatch — §7.4's own open item). Clears
   * activeJobId on success since this mechanic is no longer assigned. */
  releaseToShopHandoff(notes: string): Promise<void>;
  submitQuote(lineItems: LineItem[], total: number): Promise<void>;
  /** The mechanic's own submitted total for the active job — used by
   * MechanicTracking's completion screen (earned = total * (1 - fee)). */
  getSubmittedQuoteTotal(): Promise<number | null>;
  advanceToRepairing(): Promise<void>;
  completeJob(): Promise<void>;
}

class DemoMechanicRepository implements MechanicRepository {
  private profile() {
    const userId = requireUserId();
    return db.mechanic_profiles.find((m) => m.id === userId) ?? null;
  }

  async getMyProfile() {
    const p = getProfile();
    if (!p) return null;
    const m = db.mechanic_profiles.find((x) => x.id === p.id);
    return { name: p.full_name, rating: m?.rating_avg ?? null, radiusKm: m?.service_radius_km ?? null, mobileCapable: m?.mobile_capable ?? true, availability: m?.availability ?? false };
  }

  async getAvailability() {
    return this.profile()?.availability ?? false;
  }

  async setAvailability(available: boolean) {
    const mp = this.profile();
    if (mp) mp.availability = available;
  }

  async updateMyLocation(coord: Coord) {
    const mp = this.profile();
    if (mp) Object.assign(mp, { lat: coord.latitude, lng: coord.longitude });
  }

  async listOpenPool(nearFrom?: { coord: Coord; radiusKm: number }): Promise<OpenPoolJob[]> {
    // Mirrors the old RLS scoping: plain repair jobs always; tow jobs only
    // for a towing-capable mechanic, and tow_only only once released to
    // mechanics (§21).
    const offersTowing = this.profile()?.offers_towing ?? false;
    const pool = db.jobs
      .filter((j) => j.status === 'requested' && !j.mechanic_id)
      .filter((j) => {
        if (j.request_type === 'repair') return true;
        if (j.request_type === 'tow_and_repair') return offersTowing || j.released_to_towing_companies;
        return offersTowing && j.released_to_towing_mechanics && !j.towing_company_id;
      })
      .map(OPEN_POOL_FIELDS);
    if (!nearFrom) return pool;
    return pool.filter((job) => {
      // The sight-unseen fallback pool isn't radius-filtered — the truck
      // travels to the mechanic, not the other way round.
      if (job.request_type === 'tow_and_repair' && job.released_to_towing_companies) return true;
      if (job.lat == null || job.lng == null) return true;
      return haversineKm(nearFrom.coord, { latitude: job.lat, longitude: job.lng }) <= nearFrom.radiusKm;
    });
  }

  async getPreviewJob(jobId: string) {
    return findJob(jobId);
  }

  async getOwnShop() {
    const mp = this.profile();
    return mp ? { address: mp.shop_address, lat: mp.shop_lat, lng: mp.shop_lng } : null;
  }

  async claimJob(jobId: string, range: PriceRange) {
    const userId = requireUserId();
    const { status, fleet_pending_since } = fleetGatedStatus(jobId, 'range_pending_fleet_approval', 'range_proposed');
    const job = updateJob(
      jobId,
      { mechanic_id: userId, status, fleet_pending_since, price_range_min: range.min, price_range_max: range.max, range_comment: range.comment },
      (j) => j.status === 'requested' && j.request_type === 'repair' && !j.mechanic_id
    );
    if (!job) return false;
    activeJobId = jobId;
    return true;
  }

  async claimAndQuoteTowJob(jobId: string, lineItems: LineItem[], total: number) {
    const userId = requireUserId();
    const { status, fleet_pending_since } = fleetGatedStatus(jobId, 'tow_pending_fleet_approval', 'quoted');
    // Priority-1: this mechanic also repairs at their own shop, so the
    // drop-off is that shop.
    const shop = this.profile();
    const job = updateJob(
      jobId,
      {
        mechanic_id: userId,
        status,
        fleet_pending_since,
        dropoff_address: shop?.shop_address ?? null,
        dropoff_lat: shop?.shop_lat ?? null,
        dropoff_lng: shop?.shop_lng ?? null,
      },
      (j) => j.status === 'requested' && j.request_type === 'tow_and_repair' && !j.mechanic_id
    );
    if (!job) return false;
    insertQuote({ job_id: jobId, mechanic_id: userId, towing_company_id: null, line_items: lineItems, total, status: 'pending' });
    activeJobId = jobId;
    return true;
  }

  async claimRemoteEstimate(jobId: string, range: PriceRange) {
    const userId = requireUserId();
    const { status, fleet_pending_since } = fleetGatedStatus(jobId, 'range_pending_fleet_approval', 'range_proposed');
    const job = updateJob(
      jobId,
      { mechanic_id: userId, status, fleet_pending_since, price_range_min: range.min, price_range_max: range.max, range_comment: range.comment },
      (j) => j.status === 'requested' && j.request_type === 'tow_and_repair' && j.released_to_towing_companies && !j.mechanic_id
    );
    if (!job) return false;
    activeJobId = jobId;
    return true;
  }

  async claimAndQuoteFallbackTow(jobId: string, lineItems: LineItem[], total: number) {
    const userId = requireUserId();
    const { status, fleet_pending_since } = fleetGatedStatus(jobId, 'tow_pending_fleet_approval', 'quoted');
    const job = updateJob(
      jobId,
      { mechanic_id: userId, status, fleet_pending_since },
      (j) => j.status === 'requested' && j.request_type === 'tow_only' && j.released_to_towing_mechanics && !j.towing_company_id && !j.mechanic_id
    );
    if (!job) return false;
    insertQuote({ job_id: jobId, mechanic_id: userId, towing_company_id: null, line_items: lineItems, total, status: 'pending' });
    activeJobId = jobId;
    return true;
  }

  async getJob() {
    if (!activeJobId) return null;
    return fetchJob(activeJobId);
  }

  async listMyJobs() {
    const userId = requireUserId();
    return db.jobs
      .filter((j) => j.mechanic_id === userId && j.status !== 'completed' && j.status !== 'cancelled')
      .map((j) => ({ ...j }))
      .reverse();
  }

  async listRecentEarnings() {
    return demoEarnings.slice(0, 3);
  }

  async advanceToEnRoute() {
    if (activeJobId) updateJob(activeJobId, { status: 'mechanic_en_route' });
  }

  async beginOnSiteAssessment() {
    if (activeJobId) updateJob(activeJobId, { status: 'on_site_assessment' });
  }

  async setRepairLocation(location: RepairLocation, tow?: { partner: string; fee: number }) {
    if (!activeJobId) return;
    updateJob(activeJobId, { repair_location: location, status: 'on_site_assessment', tow_partner: tow?.partner ?? null, tow_fee: tow?.fee ?? null });
  }

  /** In-memory version of migration 0022's release_to_shop_handoff. */
  async releaseToShopHandoff(notes: string) {
    if (!activeJobId) return;
    const userId = requireUserId();
    updateJob(
      activeJobId,
      {
        status: 'requested',
        mechanic_id: null,
        request_type: 'tow_and_repair',
        released_to_towing_companies: true,
        handoff_mechanic_id: userId,
        handoff_notes: notes,
      },
      (j) => j.status === 'on_site_assessment' && j.mechanic_id === userId
    );
    activeJobId = null;
  }

  async submitQuote(lineItems: LineItem[], total: number) {
    if (!activeJobId) return;
    const userId = requireUserId();
    // ADR-12/§7.4 — a handed-off job carries the original mechanic's
    // travel fee + diagnostic cut as visible lines on the same quote.
    const job = findJob(activeJobId);
    let finalLineItems = lineItems;
    let finalTotal = total;
    if (job?.handoff_mechanic_id) {
      const diagnosticCut = Math.round(total * diagnosticHandoffRate * 100) / 100;
      finalLineItems = [...lineItems, { key: 'handoffTravel', amount: handoffTravelFee }, { key: 'handoffDiagnostic', amount: diagnosticCut }];
      finalTotal = total + handoffTravelFee + diagnosticCut;
    }
    insertQuote({ job_id: activeJobId, mechanic_id: userId, towing_company_id: null, line_items: finalLineItems, total: finalTotal, status: 'pending' });
    const { status, fleet_pending_since } = fleetGatedStatus(activeJobId, 'fleet_approval_pending', 'quoted');
    updateJob(activeJobId, { status, fleet_pending_since });
  }

  async getSubmittedQuoteTotal() {
    if (!activeJobId) return null;
    return latestQuote(activeJobId)?.total ?? null;
  }

  async advanceToRepairing() {
    startWork();
  }

  async completeJob() {
    if (!activeJobId) return;
    if (!updateJob(activeJobId, { status: 'completed' }, (j) => j.status === 'repairing')) throw new Error('Job is not in progress');
    advanceLinkedJobsAfterCompletion(activeJobId);
    activeJobId = null;
  }
}

export const mechanicRepository: MechanicRepository = route(new DemoMechanicRepository(), live?.mechanic);


// ============================================================
// Towing company — §7's new first-class role. Deliberately smaller than
// MechanicRepository: no on-site assessment, no range stage, no
// mobile-vs-shop branch — a tow job is claim → firm price → transport →
// complete, full stop (§7.2/§7.3).
// ============================================================

export interface TowingCompanyRepository {
  /** The signed-in company's own header data for the dashboard. */
  getMyProfile(): Promise<{ name: string; availability: boolean } | null>;
  getAvailability(): Promise<boolean>;
  setAvailability(available: boolean): Promise<void>;
  /** The open tow pool — tow_only jobs only (ADR-12/migration 0020
   * narrowed this: a towing company never receives a tow_and_repair job
   * directly anymore, only via an auto-created tow_only child, §7.3's
   * priority-2 fallback). Covers both the driver-originated ones (always
   * visible from creation) and the tow-only fallback-to-mechanics case
   * doesn't apply here (that's the mechanic pool, §7.2/§23). RLS
   * (migrations 0011/0020) already scopes this; not radius-filtered
   * client-side yet — no location-ping equivalent to migration 0008
   * exists for towing companies (§19), same "not built yet" gap as the
   * rest of §7. */
  listOpenTowPool(): Promise<OpenPoolJob[]>;
  getPreviewJob(jobId: string): Promise<JobRow | null>;
  /** Claims the job and submits its firm tow price in one atomic step —
   * there's no range stage to disclose first (§7.2). Returns false if
   * someone else claimed it first (same race-safe WHERE-clause pattern as
   * the mechanic repository's claim methods). */
  claimAndQuoteJob(jobId: string, lineItems: LineItem[], total: number): Promise<boolean>;
  getJob(): Promise<JobRow | null>;
  getSubmittedQuoteTotal(): Promise<number | null>;
  advanceToTransporting(): Promise<void>;
  completeJob(): Promise<void>;
}

class DemoTowingCompanyRepository implements TowingCompanyRepository {
  private profile() {
    const userId = requireUserId();
    return db.towing_company_profiles.find((t) => t.id === userId) ?? null;
  }

  async getMyProfile() {
    const p = getProfile();
    return p && { name: p.full_name, availability: db.towing_company_profiles.find((t) => t.id === p.id)?.availability ?? false };
  }

  async getAvailability() {
    return this.profile()?.availability ?? false;
  }

  async setAvailability(available: boolean) {
    const tp = this.profile();
    if (tp) tp.availability = available;
  }

  async listOpenTowPool(): Promise<OpenPoolJob[]> {
    return db.jobs
      .filter((j) => j.status === 'requested' && j.request_type === 'tow_only' && !j.towing_company_id && !j.mechanic_id)
      .map(OPEN_POOL_FIELDS);
  }

  async getPreviewJob(jobId: string) {
    return findJob(jobId);
  }

  async claimAndQuoteJob(jobId: string, lineItems: LineItem[], total: number) {
    const userId = requireUserId();
    const { status, fleet_pending_since } = fleetGatedStatus(jobId, 'tow_pending_fleet_approval', 'quoted');
    const job = updateJob(
      jobId,
      { towing_company_id: userId, status, fleet_pending_since },
      (j) => j.status === 'requested' && j.request_type === 'tow_only' && !j.towing_company_id
    );
    if (!job) return false;
    insertQuote({ job_id: jobId, mechanic_id: null, towing_company_id: userId, line_items: lineItems, total, status: 'pending' });
    activeJobId = jobId;
    return true;
  }

  async getJob() {
    if (!activeJobId) return null;
    return fetchJob(activeJobId);
  }

  async getSubmittedQuoteTotal() {
    if (!activeJobId) return null;
    return latestQuote(activeJobId)?.total ?? null;
  }

  /** §20's tow-job status walk reuses 'repairing' to mean "in transport". */
  async advanceToTransporting() {
    startWork();
  }

  async completeJob() {
    if (!activeJobId) return;
    if (!updateJob(activeJobId, { status: 'completed' }, (j) => j.status === 'repairing')) throw new Error('Job is not in progress');
    advanceLinkedJobsAfterCompletion(activeJobId);
    activeJobId = null;
  }
}

export const towingCompanyRepository: TowingCompanyRepository = route(new DemoTowingCompanyRepository(), live?.towing);
