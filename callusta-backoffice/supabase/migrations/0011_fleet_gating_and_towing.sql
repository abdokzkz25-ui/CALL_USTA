-- Fleet-gated approval + towing as a first-class role
-- (docs/callusta-complete-job-workflow.md §7/§13/§14/§19/§20/§21 — Sep 7 design
-- session). Two features landing together because they share the same
-- underlying mechanism (a fleet-manager approval gate) and the same status
-- reuse the first draft of this migration got wrong — see the
-- tow_pending_fleet_approval note below.
--
-- Scope of this migration: schema + RLS only. No app-side wiring
-- (screens, jobsRepository methods, the actual dispatch-broadcast
-- retry-exhaustion logic that flips released_to_towing_companies) exists
-- yet — that's real, separate follow-up work, not a small addition on top
-- of this file. Nothing here touches Stripe/payments; the payment-rail
-- sequencing constraint (range/quote/tow approved -> service performed ->
-- payment executes) is a business rule enforced by whichever Edge Function
-- eventually creates a payment, not something this migration can enforce
-- by itself.

-- ============================================================
-- 1. Towing Company — new role, new profile table
-- ============================================================

alter type public.app_role add value if not exists 'towing_company';

-- Uses of new enum values below compare as ::text: Postgres forbids using an
-- enum value added in the same transaction (SQLSTATE 55P04).
-- Postgres requires a new enum value to be committed before it's usable in
-- the same session/migration run in some Supabase CLI setups; if this
-- migration fails on first run referencing 'towing_company' below, split
-- this ALTER TYPE into its own migration file and re-run. (Documented here
-- rather than silently split up front, since Supabase's migration runner
-- typically handles this fine — flagged in case it doesn't in your setup.)

create table public.towing_company_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  service_area_mi integer not null default 25,
  fleet_size integer,
  vehicle_types text[] not null default '{}', -- e.g. 'flatbed', 'wheel-lift', 'heavy-duty'
  -- Pricing basis is free text for V1 (flat fee, per-mile, vehicle-class
  -- tiered — real towing companies price differently and there's no
  -- client-facing rate calculator yet). A structured pricing model is a
  -- later refinement once real towing-company partners are onboarded,
  -- same "don't build the general case before you have a real example"
  -- reasoning as everywhere else in this project.
  pricing_basis text,
  availability boolean not null default false, -- "on duty" toggle, mirrors mechanic_profiles
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  reliability_score numeric(4, 1), -- mirrors mechanic_profiles' planned column (§16), internal only
  created_at timestamptz not null default now()
);

alter table public.towing_company_profiles enable row level security;

create policy "towing_company_profiles: owner manages own"
  on public.towing_company_profiles for all
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "towing_company_profiles: support/admin full access"
  on public.towing_company_profiles for all
  using (public.current_role() in ('support_agent', 'admin'))
  with check (public.current_role() in ('support_agent', 'admin'));

-- Matched-driver-reads policy added in §4 below, after the new jobs
-- columns exist (same ordering constraint 0002/0004 hit with
-- mechanic_profiles' matched-driver policy).

-- ============================================================
-- 2. Mechanic gains an "also offers towing" flag
-- ============================================================

alter table public.mechanic_profiles
  add column offers_towing boolean not null default false;

-- ============================================================
-- 3. jobs — mobility fork, request_type, towing assignment, fleet-gate
--    audit columns, and the related_job_id link ADR-10 already scoped
--    (docs/callusta-pricing-cancellation-dispute-policy.md §10) but never
--    migrated — needed now because the tow-then-separate-repair flow
--    (§7.5) depends on it, so it's landing here instead of waiting.
-- ============================================================

create type public.job_mobility as enum ('moves', 'immobile');
create type public.job_request_type as enum ('repair', 'tow_only', 'tow_and_repair');

alter table public.jobs
  add column mobility public.job_mobility not null default 'moves',
  add column request_type public.job_request_type not null default 'repair',
  add column towing_company_id uuid references public.towing_company_profiles(id) on delete set null,
  -- Whether a tow_and_repair job has been released from the
  -- towing-capable-mechanic pool to the general towing-company pool.
  -- true immediately for tow_only (there's no mechanic-priority stage to
  -- wait out); starts false for tow_and_repair and is meant to be flipped
  -- by whatever eventually implements the retry-then-fallback dispatch
  -- logic (§7.3) — the dispatch-broadcast Edge Function this project
  -- already has as a standing ⬜ item (technical-blueprint §8), not
  -- something this migration builds.
  add column released_to_towing_companies boolean not null default false,
  add column related_job_id uuid references public.jobs(id) on delete set null,
  add column warranty_expires_at timestamptz,
  -- Fleet-manager approval audit trail. One shared decision-reason column,
  -- not one per gate — only one gate is ever pending on a given job at a
  -- time, so there's nothing to disambiguate.
  add column range_approved_by uuid references public.profiles(id) on delete set null,
  add column range_decided_at timestamptz,
  add column quote_approved_by uuid references public.profiles(id) on delete set null,
  add column quote_decided_at timestamptz,
  add column tow_approved_by uuid references public.profiles(id) on delete set null,
  add column tow_decided_at timestamptz,
  add column fleet_decision_reason text;

-- provider_type is deliberately NOT a stored column — it's derivable from
-- which of mechanic_id/towing_company_id is set, and a stored copy would
-- be one more thing that could drift out of sync with the real
-- assignment. Query with `case when mechanic_id is not null then
-- 'mechanic' when towing_company_id is not null then 'towing_company'
-- end` wherever it's needed.

-- tow_only jobs are releasable to the towing pool immediately by
-- definition (no mechanic-priority stage exists for them) — set true at
-- insert for that request_type going forward. Existing default is false,
-- which is correct for repair/tow_and_repair.
alter table public.jobs
  alter column released_to_towing_companies set default false;
-- (The app is responsible for passing released_to_towing_companies=true
-- on insert when request_type='tow_only' — not enforced by a trigger here,
-- consistent with this project's existing stance that status-transition
-- legality is app-enforced, not DB-enforced; see 0002's own comment on
-- "jobs: driver manages own".)

create index jobs_towing_company_id_idx on public.jobs(towing_company_id);
create index jobs_request_type_idx on public.jobs(request_type);
create index jobs_related_job_id_idx on public.jobs(related_job_id);

-- Now that jobs has towing_company_id, the matched-driver-reads policy for
-- towing_company_profiles can be added (same ordering reason as
-- mechanic_profiles' equivalent in 0004).
create policy "towing_company_profiles: matched driver reads"
  on public.towing_company_profiles for select
  using (
    exists (
      select 1 from public.jobs
      where jobs.towing_company_id = towing_company_profiles.id
        and jobs.driver_id = auth.uid()
    )
  );

-- ============================================================
-- 4. job_status — the tow-price gate gets its OWN status, not a reuse of
--    fleet_approval_pending. Reusing it was this migration's first draft
--    and it was wrong: fleet_approval_pending already means "mechanic has
--    traveled and assessed, so a decline still owes a travel fee"
--    (docs/callusta-complete-job-workflow.md §14). A tow-price decline before
--    any provider is dispatched owes nothing. Same status name covering
--    both would make the cancellation-billing table unable to tell them
--    apart by status alone — caught in review before this was built, not
--    after.
-- ============================================================

alter type public.job_status add value if not exists 'range_pending_fleet_approval' before 'range_accepted';
alter type public.job_status add value if not exists 'tow_pending_fleet_approval' before 'accepted';

-- ============================================================
-- 5. cancelled_by gains the two new parties who can now be at fault for
--    a cancellation: a fleet manager declining a gate, and a towing
--    company backing out the way a mechanic already could.
-- ============================================================

alter type public.job_cancelled_by add value if not exists 'fleet_manager';
alter type public.job_cancelled_by add value if not exists 'towing_company';

-- ============================================================
-- 6. RLS — towing company sees/claims the open tow pool
--    (mirrors "jobs: mechanic reads open pool"/"claims open job" from
--    0002/0004, including that migration's load-bearing current_role()
--    check — a driver must not be able to see or self-claim a tow job by
--    matching on columns alone).
-- ============================================================

create policy "jobs: towing_company reads open tow pool"
  on public.jobs for select
  using (
    status = 'requested'
    and towing_company_id is null
    and request_type in ('tow_only', 'tow_and_repair')
    and released_to_towing_companies = true
    and public.current_role()::text = 'towing_company'
  );

create policy "jobs: towing_company claims open tow job"
  on public.jobs for update
  using (
    status = 'requested'
    and towing_company_id is null
    and request_type in ('tow_only', 'tow_and_repair')
    and released_to_towing_companies = true
    and public.current_role()::text = 'towing_company'
  )
  with check (towing_company_id = auth.uid() and public.current_role()::text = 'towing_company');

create policy "jobs: towing_company reads assigned"
  on public.jobs for select
  using (towing_company_id = auth.uid());

create policy "jobs: towing_company updates assigned"
  on public.jobs for update
  using (towing_company_id = auth.uid())
  with check (towing_company_id = auth.uid());

-- ============================================================
-- 7. RLS — mechanic's open-pool policies need narrowing now that
--    request_type exists. Before this migration every mechanic could see
--    every open 'requested' job regardless of type; that's now wrong on
--    two counts: tow_only should never reach a mechanic at all, and
--    tow_and_repair should only reach mechanics who actually offer
--    towing, and only before it's been released to the towing-company
--    pool (§7.3's priority order). Drop + recreate, same pattern 0004
--    used to fix the original open-pool bug.
-- ============================================================

drop policy "jobs: mechanic reads open pool" on public.jobs;
drop policy "jobs: mechanic claims open job" on public.jobs;

create policy "jobs: mechanic reads open pool"
  on public.jobs for select
  using (
    status = 'requested'
    and mechanic_id is null
    and public.current_role() = 'mechanic'
    and (
      request_type = 'repair'
      or (
        request_type = 'tow_and_repair'
        and released_to_towing_companies = false
        and exists (
          select 1 from public.mechanic_profiles mp
          where mp.id = auth.uid() and mp.offers_towing = true
        )
      )
    )
  );

create policy "jobs: mechanic claims open job"
  on public.jobs for update
  using (
    status = 'requested'
    and mechanic_id is null
    and public.current_role() = 'mechanic'
    and (
      request_type = 'repair'
      or (
        request_type = 'tow_and_repair'
        and released_to_towing_companies = false
        and exists (
          select 1 from public.mechanic_profiles mp
          where mp.id = auth.uid() and mp.offers_towing = true
        )
      )
    )
  )
  with check (mechanic_id = auth.uid() and public.current_role() = 'mechanic');

-- ============================================================
-- 8. RLS — fleet_manager's approval policy (0009) extended to cover the
--    two new pending statuses, not just the original quoted/
--    fleet_approval_pending pair. Drop + recreate rather than a parallel
--    policy, since it's the same rule (own fleet's jobs, gated by status)
--    just widened.
-- ============================================================

drop policy "jobs: fleet_manager approves/declines own fleet's jobs" on public.jobs;

create policy "jobs: fleet_manager approves/declines own fleet's jobs"
  on public.jobs for update
  using (
    fleet_id = public.current_fleet_id()
    and status::text in (
      'range_proposed', 'range_pending_fleet_approval',
      'quoted', 'fleet_approval_pending',
      'tow_pending_fleet_approval'
    )
  )
  with check (fleet_id = public.current_fleet_id());

-- fleet_manager already has a SELECT policy on quotes joined through
-- jobs.fleet_id (0009) — unaffected by any of the above, no change needed.
