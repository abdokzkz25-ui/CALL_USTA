// P2-03: Supabase implementations of the repository interfaces in
// jobsRepository.ts. Runs as the signed-in user's JWT under RLS (never the
// service role). Picked at runtime by jobsRepository.ts when a session exists.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { JobsRepository, MechanicRepository, TowingCompanyRepository, JobRow, JobStatus, PriceRange, RepairLocation } from './jobsRepository';
import { currentRequest, resetCurrentRequest, driverCoord, paymentState, handoffTravelFee, diagnosticHandoffRate, LineItem, Coord } from './fixtures';
import { mapJob, mapPoolJob, filterNear, mapChat, mapProvider, mapQuoteView, mapMechanicSelf, mapFinished, withHandoffLines } from './supabaseMappers';

/** The single "active job" pointer lives in jobsRepository.ts; shared via this. */
export type ActiveJob = { get(): string | null; set(id: string | null): void };

const PENDING_FLEET = ['range_pending_fleet_approval', 'fleet_approval_pending', 'tow_pending_fleet_approval'];

export function createSupabaseRepositories(sb: SupabaseClient, uidOf: () => string | null, active: ActiveJob) {
  const uid = () => {
    const id = uidOf();
    if (!id) throw new Error('Not signed in');
    return id;
  };
  // PostgREST returns {data,error}; surface errors instead of silently dropping writes.
  const ok = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (r.error) throw new Error(r.error.message);
    return r.data as NonNullable<T>; // maybeSingle() callers still null-check with ?.
  };
  const jobById = async (id: string): Promise<JobRow | null> => {
    const r = ok(await sb.from('jobs').select('*').eq('id', id).maybeSingle());
    return r ? mapJob(r) : null;
  };
  const activeJob = async () => {
    const id = active.get();
    return id ? jobById(id) : null;
  };
  /** Conditional UPDATE — the WHERE clause is the race guard. True if a row changed. */
  const updateWhere = async (id: string, patch: Record<string, unknown>, where: Record<string, unknown> = {}, nulls: string[] = []) => {
    let q = sb.from('jobs').update(patch).eq('id', id);
    for (const [k, v] of Object.entries(where)) q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v as never);
    for (const k of nulls) q = q.is(k, null);
    return ok(await q.select('id')).length > 0;
  };
  const patchActive = async (patch: Record<string, unknown>, where: Record<string, unknown> = {}) => {
    const id = active.get();
    return id ? updateWhere(id, patch, where) : false;
  };
  const latestQuote = async (jobId: string) =>
    ok(await sb.from('quotes').select('*').eq('job_id', jobId).order('created_at', { ascending: false }).limit(1).maybeSingle());
  /** Atomic server-side write (0030). 'lost_race' = the job/quote status guard no longer matched. */
  const rpcOrThrow = async (fn: string, args: Record<string, unknown>) => {
    if (!(await rpc(fn, args))) throw new Error('This job changed — refresh and try again.');
  };
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await sb.rpc(fn, args);
    if (!error) return true;
    if (error.message.includes('lost_race')) return false;
    throw new Error(error.message);
  };
  const providerOf = async (job: JobRow) => {
    if (job.mechanic_id) {
      const [p, m] = await Promise.all([
        sb.from('profiles').select('full_name').eq('id', job.mechanic_id).maybeSingle(),
        sb.from('mechanic_profiles').select('rating_avg, services, lat, lng').eq('id', job.mechanic_id).maybeSingle(),
      ]);
      return mapProvider('mechanic', p.data, m.data, 'Your mechanic');
    }
    if (job.towing_company_id) {
      // ponytail: profiles RLS only lets a driver read a matched *mechanic's* name (0005), so this is usually the fallback.
      const [p, t] = await Promise.all([
        sb.from('profiles').select('full_name').eq('id', job.towing_company_id).maybeSingle(),
        sb.from('towing_company_profiles').select('rating_avg').eq('id', job.towing_company_id).maybeSingle(),
      ]);
      return mapProvider('towing_company', p.data, t.data, 'Your tow provider');
    }
    return null;
  };
  /** Mechanic/tow-company availability + completion hooks shared by both provider repos. */
  const profileTable = (t: 'mechanic_profiles' | 'towing_company_profiles') => ({
    get: async () => !!ok(await sb.from(t).select('availability').eq('id', uid()).maybeSingle())?.availability,
    set: async (availability: boolean) => requireRow(await sb.from(t).update({ availability }).eq('id', uid()).select('id'), 'Provider profile not found'),
  });
  /** A profile update that matches no row (missing profile row) must not look like success. */
  const requireRow = (r: { data: unknown[] | null; error: { message: string } | null }, msg: string) => {
    if (ok(r).length === 0) throw new Error(msg);
  };
  /** Work starts only once the price is accepted (0032 enforces it too). A retry while already repairing is fine. */
  const startWork = async () => {
    if (!(await patchActive({ status: 'repairing' }, { status: ['accepted', 'repairing'] }))) {
      throw new Error('The price has not been accepted yet');
    }
  };
  const finishJob = async () => {
    const job = await activeJob();
    if (!job) return;
    // Guarded: only an in-progress job completes (already-completed = retry, carry on to the idempotent RPCs).
    if (!(await updateWhere(job.id, { status: 'completed' }, { status: 'repairing' })) && job.status !== 'completed') {
      throw new Error('Job is not in progress');
    }
    // Existing RPCs (0021): spawn the follow-up repair / advance the waiting repair job.
    if (job.request_type === 'tow_and_repair') ok(await sb.rpc('create_followup_repair_job', { completed_tow_job_id: job.id }));
    else if (job.request_type === 'tow_only' && job.related_job_id) ok(await sb.rpc('advance_repair_after_tow_delivery', { completed_tow_job_id: job.id }));
    active.set(null);
  };
  /** Completed jobs where this person is the driver / the mechanic. */
  const finished = async (mine: 'driver_id' | 'mechanic_id', limit: number) => {
    const jobs = ok(await sb.from('jobs').select('id, category, subcategory, request_type, fleet_id, mechanic_id, created_at')
      .eq(mine, uid()).eq('status', 'completed').order('created_at', { ascending: false }).limit(limit));
    if (!jobs.length) return [];
    const ids = jobs.map((j) => j.id);
    const ustas = [...new Set(jobs.map((j) => j.mechanic_id).filter(Boolean))] as string[];
    const [quotes, reviews, people] = await Promise.all([
      sb.from('quotes').select('job_id, total, status').in('job_id', ids).then(ok),
      sb.from('reviews').select('job_id, rating').in('job_id', ids).then(ok),
      mine === 'driver_id' && ustas.length ? sb.from('profiles').select('id, full_name').in('id', ustas).then(ok) : [],
    ]);
    return mapFinished(jobs, quotes, reviews, people);
  };
  const quoteTotal = async () => {
    const id = active.get();
    const q = id ? await latestQuote(id) : null;
    return q ? Number(q.total) : null;
  };

  const driver: JobsRepository = {
    async requestHelp() {
      const driverId = uid();
      const isTow = currentRequest.requestType !== 'repair';
      const row = ok(
        await sb.from('jobs').insert({
          driver_id: driverId,
          // fleet_id (0030) and the vehicle (20261217210000) are set by before-insert triggers.
          category: isTow ? null : currentRequest.categoryId,
          subcategory: isTow ? null : currentRequest.subissueId,
          description: currentRequest.description || null,
          description_tr: currentRequest.descriptionTr?.slice(0, 2000) ?? null,
          safety_flags: currentRequest.safetyFlags ?? [],
          blocking_traffic: currentRequest.blockingTraffic,
          mobility: currentRequest.mobility,
          request_type: currentRequest.requestType,
          released_to_towing_companies: currentRequest.requestType === 'tow_only',
          lat: driverCoord.latitude,
          lng: driverCoord.longitude,
          dropoff_address: currentRequest.requestType === 'tow_only' ? currentRequest.dropoffAddress || null : null,
        }).select('id').single(),
      );
      active.set(row.id);
      await uploadMedia(row.id);
      return { jobId: row.id };
    },
    getJob: activeJob,
    async getMatchedMechanic() {
      const job = await activeJob();
      return job?.mechanic_id ? providerOf(job) : null;
    },
    async getMatchedProvider() {
      const job = await activeJob();
      return job ? providerOf(job) : null;
    },
    async getQuote() {
      const job = await activeJob();
      if (!job) return null;
      const [q, provider] = await Promise.all([latestQuote(job.id), providerOf(job)]);
      return q && provider ? mapQuoteView(job, q, provider) : null;
    },
    async acceptRange() {
      const id = active.get();
      if (!id) return;
      const done = await updateWhere(id, { status: 'range_accepted', range_accepted_at: new Date().toISOString() }, { status: 'range_proposed' });
      const job = done ? await jobById(id) : null;
      if (job?.request_type === 'tow_and_repair' && job.released_to_towing_companies) await driver.confirmTowForRemoteEstimate(id);
    },
    async confirmTowForRemoteEstimate(jobId) {
      const job = await jobById(jobId);
      if (job?.status !== 'range_accepted') return;
      ok(await sb.rpc('create_tow_for_remote_estimate', { repair_job_id: jobId }));
    },
    async declineRange(reasonKey) {
      await patchActive({ status: 'cancelled', cancel_reason: reasonKey, cancelled_by: 'driver' }, { status: 'range_proposed' });
      active.set(null);
      resetCurrentRequest();
    },
    async escalateFleetApproval() {
      await patchActive({ fleet_escalated_at: new Date().toISOString() }, { status: PENDING_FLEET });
    },
    async releaseTowJobToFallbackIfStale(job) {
      const stale = Date.now() - new Date(job.created_at).getTime() > 3 * 60 * 1000; // TOW_POOL_TIMEOUT_MS
      if (!stale || job.status !== 'requested') return;
      if (job.request_type === 'tow_and_repair' && !job.mechanic_id && !job.released_to_towing_companies) {
        await updateWhere(job.id, { released_to_towing_companies: true }, { status: 'requested' }, ['mechanic_id']);
      } else if (job.request_type === 'tow_only' && !job.towing_company_id && !job.mechanic_id && !job.released_to_towing_mechanics) {
        await updateWhere(job.id, { released_to_towing_mechanics: true }, { status: 'requested' }, ['towing_company_id', 'mechanic_id']);
      }
    },
    async acceptQuote() {
      const id = active.get();
      if (id) await rpcOrThrow('accept_quote', { p_job_id: id });
    },
    async declineQuote(reasonKey) {
      const id = active.get();
      if (id) await rpcOrThrow('decline_quote', { p_job_id: id, p_reason: reasonKey });
    },
    async getChatMessages() {
      const id = active.get();
      if (!id) return [];
      return mapChat(ok(await sb.from('chat_messages').select('sender_id, text').eq('job_id', id).order('created_at')), uid());
    },
    async sendChatMessage(text) {
      const id = active.get();
      if (!id || !text.trim()) return;
      ok(await sb.from('chat_messages').insert({ job_id: id, sender_id: uid(), text: text.trim() }));
    },
    // Cash or fleet bill (ADR-004): nothing to charge, and `payments` is read-only for participants.
    async pay(method) {
      paymentState.method = method;
    },
    async cancelJob(reasonKey) {
      await patchActive({ status: 'cancelled', cancel_reason: reasonKey, cancelled_by: 'driver' });
      active.set(null);
      resetCurrentRequest();
    },
    async submitReview(rating, comment) {
      const id = active.get();
      if (id) ok(await sb.from('reviews').insert({ job_id: id, author_id: uid(), rating, comment }));
      active.set(null);
      resetCurrentRequest();
    },
    listHistory: () => finished('driver_id', 100),
  };

  /** Best-effort: job-media bucket, `<jobId>/<name>` (0006). A failed upload never blocks the request.
   * No upsert: the job is new, and overwriting would need an update policy. */
  async function uploadMedia(jobId: string) {
    const up = async (uri: string | null | undefined, name: string, mime: string) => {
      if (!uri) return null;
      try {
        const body = await (await fetch(uri)).arrayBuffer();
        const path = `${jobId}/${name}`;
        const { error } = await sb.storage.from('job-media').upload(path, body, { contentType: mime });
        return error ? null : path;
      } catch {
        return null;
      }
    };
    const [photo, video] = await Promise.all([up(currentRequest.photoUri, 'photo.jpg', 'image/jpeg'), up(currentRequest.videoUri, 'video.mp4', 'video/mp4')]);
    if (photo || video) await sb.from('jobs').update({ photos: photo ? [photo] : [], videos: video ? [video] : [] }).eq('id', jobId);
  }

  /** claim_job RPC (0030): job status + quote in one transaction. False = someone else got it. */
  const claim = async (jobId: string, kind: string, extra: Record<string, unknown> = {}) => {
    if (!(await rpc('claim_job', { p_job_id: jobId, p_kind: kind, ...extra }))) return false;
    active.set(jobId);
    return true;
  };
  const rangeArgs = (r: PriceRange) => ({ p_range_min: r.min, p_range_max: r.max, p_range_comment: r.comment });
  const quoteArgs = (lineItems: LineItem[], total: number) => ({ p_line_items: lineItems, p_total: total });

  const myName = async () => ok(await sb.from('profiles').select('full_name').eq('id', uid()).maybeSingle())?.full_name ?? '';

  const mechanic: MechanicRepository = {
    async getMyProfile() {
      const [name, m] = await Promise.all([
        myName(),
        sb.from('mechanic_profiles').select('rating_avg, service_radius_mi, mobile_capable, availability').eq('id', uid()).maybeSingle().then(ok),
      ]);
      return mapMechanicSelf(name, m);
    },
    getAvailability: profileTable('mechanic_profiles').get,
    setAvailability: profileTable('mechanic_profiles').set,
    async updateMyLocation(c: Coord) {
      requireRow(await sb.from('mechanic_profiles').update({ lat: c.latitude, lng: c.longitude, location_updated_at: new Date().toISOString() }).eq('id', uid()).select('id'), 'Mechanic profile not found');
    },
    async listOpenPool(nearFrom) {
      // RLS already scopes this to what this mechanic may see (§21).
      const pool = ok(await sb.from('jobs').select('*').eq('status', 'requested').is('mechanic_id', null)).map(mapPoolJob);
      return nearFrom ? filterNear(pool, nearFrom.coord, nearFrom.radiusKm) : pool;
    },
    getPreviewJob: jobById,
    async getOwnShop() {
      const r = ok(await sb.from('mechanic_profiles').select('shop_address, shop_lat, shop_lng').eq('id', uid()).maybeSingle());
      return r ? { address: r.shop_address, lat: r.shop_lat == null ? null : Number(r.shop_lat), lng: r.shop_lng == null ? null : Number(r.shop_lng) } : null;
    },
    claimJob: (jobId, range: PriceRange) => claim(jobId, 'repair', rangeArgs(range)),
    claimAndQuoteTowJob: (jobId, lineItems, total) => claim(jobId, 'tow_quote', quoteArgs(lineItems, total)), // drop-off = own shop, set server-side
    claimRemoteEstimate: (jobId, range) => claim(jobId, 'remote_estimate', rangeArgs(range)),
    claimAndQuoteFallbackTow: (jobId, lineItems, total) => claim(jobId, 'fallback_tow', quoteArgs(lineItems, total)),
    getJob: activeJob,
    async listMyJobs() {
      return ok(await sb.from('jobs').select('*').eq('mechanic_id', uid()).not('status', 'in', '(completed,cancelled)').order('created_at', { ascending: false })).map(mapJob);
    },
    listRecentEarnings: () => finished('mechanic_id', 3),
    async advanceToEnRoute() {
      await patchActive({ status: 'mechanic_en_route' });
    },
    async beginOnSiteAssessment() {
      await patchActive({ status: 'on_site_assessment' });
    },
    async setRepairLocation(location: RepairLocation, tow) {
      await patchActive({ repair_location: location, status: 'on_site_assessment', tow_partner: tow?.partner ?? null, tow_fee: tow?.fee ?? null });
    },
    async releaseToShopHandoff(notes) {
      const id = active.get();
      if (!id) return;
      ok(await sb.rpc('release_to_shop_handoff', { job_id: id, notes }));
      active.set(null);
    },
    async submitQuote(lineItems, total) {
      const id = active.get();
      if (!id) return;
      const job = await jobById(id);
      const q = job?.handoff_mechanic_id ? withHandoffLines(lineItems, total, handoffTravelFee, diagnosticHandoffRate) : { lineItems, total };
      // Only from on_site_assessment, so a double tap cannot create a second quote.
      await rpcOrThrow('submit_quote', { p_job_id: id, p_line_items: q.lineItems, p_total: q.total });
    },
    getSubmittedQuoteTotal: quoteTotal,
    advanceToRepairing: startWork,
    completeJob: finishJob,
  };

  const towing: TowingCompanyRepository = {
    async getMyProfile() {
      const [name, availability] = await Promise.all([myName(), profileTable('towing_company_profiles').get()]);
      return { name, availability };
    },
    getAvailability: profileTable('towing_company_profiles').get,
    setAvailability: profileTable('towing_company_profiles').set,
    async listOpenTowPool() {
      return ok(await sb.from('jobs').select('*').eq('status', 'requested').eq('request_type', 'tow_only').is('towing_company_id', null).is('mechanic_id', null)).map(mapPoolJob);
    },
    getPreviewJob: jobById,
    claimAndQuoteJob: (jobId, lineItems, total) => claim(jobId, 'tow', quoteArgs(lineItems, total)),
    getJob: activeJob,
    getSubmittedQuoteTotal: quoteTotal,
    advanceToTransporting: startWork, // §20: tow jobs reuse 'repairing' for "in transport"
    completeJob: finishJob,
  };

  return {
    driver, mechanic, towing,
    async getFollowUpJob(originalJobId: string) {
      const r = ok(await sb.from('jobs').select('*').eq('related_job_id', originalJobId).limit(1).maybeSingle());
      return r ? mapJob(r) : null;
    },
    async getVehiclePlate(job: JobRow): Promise<string | null> {
      if (!job.vehicle_id) return null;
      return ok(await sb.from('vehicles').select('plate').eq('id', job.vehicle_id).maybeSingle())?.plate ?? null;
    },
    async getJobMediaUrls(job: JobRow) {
      const sign = async (p: string | undefined) => (p ? (await sb.storage.from('job-media').createSignedUrl(p, 3600)).data?.signedUrl ?? null : null);
      return { photoUrl: await sign(job.photos[0]), videoUrl: await sign(job.videos[0]) };
    },
  };
}
