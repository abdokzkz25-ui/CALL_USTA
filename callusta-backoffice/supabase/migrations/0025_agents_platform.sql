-- Agents + platform foundation (production-plan.md §1, §3, §7b, card P0-03):
--   1. agent_runs      — audit/cost log of every AI call (replaces in-memory runLog.ts)
--   2. ai_quota        — per-user daily counters, atomic via rpc_consume_ai_quota
--   3. rate_limits     — Postgres-backed fixed-window counters (platform module)
--   4. profiles.role_chosen + set_initial_role — one-time role pick after signup
--   5. domain_events   — transactional outbox (written by triggers/RPCs, read by the server)
--   6. pg_cron retention — agent_runs older than 30 days are deleted
--
-- Security posture for everything below: RLS on, clients get at most SELECT
-- on their own rows, all writes go through service role or the security
-- definer RPCs here. Every security definer function pins search_path = ''
-- (fully qualified names) and has execute revoked from public/anon.

-- ============================================================
-- 1. agent_runs
-- ============================================================

-- user_id is ON DELETE CASCADE, not SET NULL: transcript is personal data
-- (KVKK). Even masked, a transcript tied to nothing is still a stored voice/
-- text record we have no purpose to keep, and an orphaned row can't be
-- served back to its owner. Account deletion = erasure of their runs.
-- (Cost analytics for deleted users is the trade-off; aggregate cost lives
-- in ai_quota, which cascades too — acceptable, 30-day retention anyway.)
create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  agent text not null check (agent in ('intake', 'quote', 'status', 'handsfree')),
  input_kind text not null check (input_kind in ('audio', 'text')),
  transcript text, -- already PII-masked by the app; audio is never stored
  language text,
  model text,
  output_json jsonb,
  flags text[] not null default '{}',
  latency_ms integer,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(12, 6) not null default 0,
  status text not null check (status in ('ok', 'fallback', 'error', 'refused')),
  human_decision text check (human_decision in ('confirmed', 'edited', 'discarded')),
  created_at timestamptz not null default now()
);

create index agent_runs_user_id_created_at_idx on public.agent_runs (user_id, created_at);
-- FK index so deleting a job doesn't seq-scan agent_runs.
create index agent_runs_job_id_idx on public.agent_runs (job_id) where job_id is not null;

alter table public.agent_runs enable row level security;

create policy "agent_runs: owner reads own"
  on public.agent_runs for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No insert/update/delete policies on purpose; revoke so a missing policy
-- isn't the only line of defense.
revoke all on public.agent_runs from anon, authenticated;
grant select on public.agent_runs to authenticated;

-- ============================================================
-- 2. ai_quota
-- ============================================================

create table public.ai_quota (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  intakes integer not null default 0,
  transcribes integer not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  primary key (user_id, day)
);

alter table public.ai_quota enable row level security;

create policy "ai_quota: owner reads own"
  on public.ai_quota for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.ai_quota from anon, authenticated;
grant select on public.ai_quota to authenticated;

-- Atomically counts one call of p_kind ('intake' | 'transcribe') against
-- p_uid's row for today (UTC) and adds p_cost. Limits are hard-coded here,
-- not client-supplied. Returns false, changing nothing, once that kind's
-- counter has reached its limit. Single statement, so concurrent calls
-- can't both slip under the limit.
-- Called only by the Next.js server (service role) after it verified the JWT.
-- Quota is consumed before the AI call and never refunded: accepted.
create function public.rpc_consume_ai_quota(p_uid uuid, p_kind text, p_cost numeric)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_limit integer;
  v_intakes integer := (p_kind = 'intake')::integer;
  v_transcribes integer := (p_kind = 'transcribe')::integer;
begin
  if p_uid is null then
    raise exception 'p_uid is required.';
  end if;
  if p_kind is null or p_kind not in ('intake', 'transcribe') then
    raise exception 'Unknown quota kind.';
  end if;
  if p_cost is null or p_cost < 0 then
    raise exception 'Invalid cost.';
  end if;
  v_limit := case p_kind when 'intake' then 20 else 200 end;

  -- First call of the day inserts (count 1 <= limit, always allowed).
  -- Later calls update only while the relevant counter is below the limit;
  -- when the WHERE fails no row is affected and FOUND is false.
  insert into public.ai_quota as q (user_id, day, intakes, transcribes, cost_usd)
  values (p_uid, v_day, v_intakes, v_transcribes, p_cost)
  on conflict (user_id, day) do update
    set intakes = q.intakes + excluded.intakes,
        transcribes = q.transcribes + excluded.transcribes,
        cost_usd = q.cost_usd + excluded.cost_usd
    where (case p_kind when 'intake' then q.intakes else q.transcribes end) < v_limit;

  return found;
end;
$$;

revoke execute on function public.rpc_consume_ai_quota(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.rpc_consume_ai_quota(uuid, text, numeric) to service_role;

-- Today's row for the caller (zero rows if they haven't used anything yet).
-- Invoker + the owner-select policy above is enough; no definer needed.
create function public.rpc_my_ai_quota()
returns setof public.ai_quota
language sql stable
set search_path = ''
as $$
  select * from public.ai_quota
  where user_id = (select auth.uid())
    and day = (now() at time zone 'utc')::date;
$$;

revoke execute on function public.rpc_my_ai_quota() from public, anon;
grant execute on function public.rpc_my_ai_quota() to authenticated;

-- ============================================================
-- 3. rate_limits (platform module)
-- ============================================================

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Fixed-window counter. Returns true while p_uid is within p_max hits for
-- the current window. The stored key is p_uid || ':' || p_key. Server-only
-- (service role, after JWT verification), so limits are caller-chosen but
-- bounded here.
-- ponytail: fixed window allows a 2x burst at the window edge; swap to
-- sliding/token-bucket if that matters.
create function public.rpc_rate_limit_hit(p_uid uuid, p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_count integer;
begin
  if p_uid is null or p_key is null or p_key = '' or length(p_key) > 100
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400
     or p_max is null or p_max < 0 then
    raise exception 'Invalid rate-limit arguments.';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (key, window_start, count)
  values (p_uid::text || ':' || p_key, v_window, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into v_count;

  return v_count <= p_max;
end;
$$;

revoke execute on function public.rpc_rate_limit_hit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rpc_rate_limit_hit(uuid, text, integer, integer) to service_role;

-- ============================================================
-- 4. profiles.role_chosen + set_initial_role
-- ============================================================

-- Existing rows already have a role in use → backfill true. Adding with
-- default true then flipping the default avoids a row-by-row UPDATE (and
-- the profiles update triggers); new signups get false.
alter table public.profiles add column role_chosen boolean not null default true;
alter table public.profiles alter column role_chosen set default false;

-- One-time role pick. Only the three self-service roles; fleet_manager is
-- reachable only via create_fleet_self_serve, support/admin never.
-- Uses the same transaction-local trusted-call bypass as 0023 so the
-- 0003 self-escalation guard lets this one role change through.
create function public.set_initial_role(p_role text)
returns public.profiles
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_chosen boolean;
  v_role public.app_role;
  v_fleet uuid;
  updated_profile public.profiles;
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Must be signed in to choose a role.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('driver', 'mechanic', 'towing_company') then
    raise exception 'Role must be driver, mechanic or towing_company.';
  end if;

  select role_chosen, role, fleet_id into v_chosen, v_role, v_fleet
  from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'Profile not found.';
  end if;
  if v_chosen then
    raise exception 'Role has already been chosen.';
  end if;
  if v_role not in ('driver', 'mechanic', 'towing_company') or v_fleet is not null then
    raise exception 'This account cannot change its role.';
  end if;

  perform set_config('callusta.internal_trusted_call', 'true', true);

  update public.profiles
  set role = p_role::public.app_role, role_chosen = true
  where id = v_uid
  returning * into updated_profile;

  perform set_config('callusta.internal_trusted_call', 'false', true);

  return updated_profile;
end;
$$;

revoke execute on function public.set_initial_role(text) from public, anon;
grant execute on function public.set_initial_role(text) to authenticated;

-- Without this, the owner-update policy would let a user flip their own
-- role_chosen back to false and re-pick, defeating "only once". Same body as
-- 0023's version plus the role_chosen clause (fully qualified, search_path
-- pinned as part of the P0 definer audit).
create or replace function public.prevent_profiles_self_privilege_escalation()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.current_role() in ('support_agent', 'admin') then
    return new;
  end if;
  if current_setting('callusta.internal_trusted_call', true) = 'true' then
    return new;
  end if;
  if new.role <> old.role then
    raise exception 'Cannot change your own role.';
  end if;
  if new.role_chosen is distinct from old.role_chosen then
    raise exception 'Cannot change role_chosen directly.';
  end if;
  if new.fleet_id is distinct from old.fleet_id then
    raise exception 'Cannot change your own fleet_id directly — contact support to link a fleet.';
  end if;
  return new;
end;
$$;

-- 0023's create_fleet_self_serve, body unchanged except that it now also sets
-- role_chosen = true (a new fleet manager must not be offered the role picker).
create or replace function public.create_fleet_self_serve(
  p_fleet_name text,
  p_mc_dot_number text,
  p_billing_contact_name text,
  p_billing_contact_email text,
  p_payment_method_id uuid
)
returns public.fleets
language plpgsql security definer
set search_path = public
as $$
declare
  new_fleet public.fleets;
begin
  if auth.uid() is null then
    raise exception 'Must be signed in to create a fleet.';
  end if;

  if (select role from public.profiles where id = auth.uid()) <> 'driver' then
    raise exception 'This account is already a fleet manager, or another role — cannot create a second fleet.';
  end if;

  if (select fleet_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'This account is already linked to a fleet.';
  end if;

  insert into public.fleets (
    name, mc_dot_number, billing_contact_name, billing_contact_email, payment_method_id, status
  ) values (
    p_fleet_name, p_mc_dot_number, p_billing_contact_name, p_billing_contact_email, p_payment_method_id, 'pending'
  ) returning * into new_fleet;

  perform set_config('callusta.internal_trusted_call', 'true', true);

  update public.profiles
  set role = 'fleet_manager', fleet_id = new_fleet.id, role_chosen = true
  where id = auth.uid();

  return new_fleet;
end;
$$;

-- ============================================================
-- 5. domain_events (outbox)
-- ============================================================

create table public.domain_events (
  id bigserial primary key,
  type text not null,
  aggregate_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

-- The worker only ever scans the unprocessed tail.
create index domain_events_unprocessed_idx
  on public.domain_events (created_at)
  where processed_at is null;

-- RLS on, no policies: invisible to clients; service role bypasses RLS.
alter table public.domain_events enable row level security;
revoke all on public.domain_events from anon, authenticated;
revoke all on sequence public.domain_events_id_seq from anon, authenticated;

-- ============================================================
-- 6. pg_cron retention (tolerates the extension being unavailable locally)
-- ============================================================

do $$
begin
  create extension if not exists pg_cron;

  perform cron.schedule(
    'agent_runs_retention',
    '17 3 * * *',
    $cron$delete from public.agent_runs where created_at < now() - interval '30 days'$cron$
  );
  -- Expired rate-limit windows are dead weight; same sweep cadence.
  perform cron.schedule(
    'rate_limits_cleanup',
    '23 3 * * *',
    $cron$delete from public.rate_limits where window_start < now() - interval '1 day'$cron$
  );
  perform cron.schedule(
    'domain_events_cleanup',
    '29 3 * * *',
    $cron$delete from public.domain_events where processed_at < now() - interval '7 days'$cron$
  );
  perform cron.schedule(
    'ai_quota_cleanup',
    '31 3 * * *',
    $cron$delete from public.ai_quota where day < current_date - 90$cron$
  );
exception when others then
  raise warning 'pg_cron unavailable (%), skipping retention jobs — schedule them manually', sqlerrm;
end;
$$;
