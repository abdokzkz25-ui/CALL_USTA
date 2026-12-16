-- Fleet hardening (P1-08 review) + account_requests follow-ups.
--   1. jobs: only a fleet_manager may use the fleet approval UPDATE policy, and
--      a trigger limits which columns/statuses a manager can touch.
--   2. rpc_fleet_decide_job: approve/decline in one transaction (quote accept
--      + tow creation included).
--   3. account_requests: keep first submission, consented_at, updated_at index,
--      180-day retention.
-- Uses of enum values compare as ::text (55P04, see 0011).

-- ============================================================
-- 1a. Policy: add the role check missing from 0011.
-- ============================================================

drop policy "jobs: fleet_manager approves/declines own fleet's jobs" on public.jobs;

create policy "jobs: fleet_manager approves/declines own fleet's jobs"
  on public.jobs for update
  using (
    public.current_role()::text = 'fleet_manager'
    and fleet_id = public.current_fleet_id()
    and status::text in (
      'range_proposed', 'range_pending_fleet_approval',
      'quoted', 'fleet_approval_pending',
      'tow_pending_fleet_approval'
    )
  )
  with check (
    public.current_role()::text = 'fleet_manager'
    and fleet_id = public.current_fleet_id()
  );

-- ============================================================
-- 1b. Guard: a fleet manager may only write the decision columns.
--     rpc_fleet_decide_job (below) sets app.fleet_decide for its own
--     transaction so the tow creation it triggers is not blocked.
--     ponytail: GUC flag; PostgREST cannot call pg_catalog.set_config, so
--     clients cannot set it. Move to a service-role path if that changes.
-- ============================================================

create or replace function public.prevent_fleet_gate_bypass()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  allowed text[] := array[
    'status', 'updated_at',
    'range_accepted_at', 'range_approved_by', 'range_decided_at',
    'quote_approved_by', 'quote_decided_at',
    'tow_approved_by', 'tow_decided_at',
    'cancel_reason', 'cancelled_by', 'fleet_decision_reason'
  ];
begin
  -- Trusted, non-user contexts (service-role calls) skip this check.
  if auth.uid() is null then
    return new;
  end if;
  if public.current_role()::text = 'fleet_manager' then
    if coalesce(current_setting('app.fleet_decide', true), '') = 'on' then
      return new;
    end if;
    if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
      raise exception 'Fleet managers can only record an approval or decline on a job.';
    end if;
    if new.status::text is distinct from old.status::text then
      if old.status::text = 'range_pending_fleet_approval'
         and new.status::text not in ('range_accepted', 'cancelled') then
        raise exception 'Range approval must become range_accepted or cancelled.';
      elsif old.status::text = 'fleet_approval_pending'
         and new.status::text not in ('accepted', 'cancelled') then
        raise exception 'Quote approval must become accepted or cancelled.';
      elsif old.status::text = 'tow_pending_fleet_approval'
         and new.status::text not in ('accepted', 'cancelled') then
        raise exception 'Tow approval must become accepted or cancelled.';
      end if;

      if new.status::text = 'cancelled' then
        if new.cancelled_by is distinct from 'fleet_manager' then
          raise exception 'Fleet declines must record the fleet-manager decision.';
        end if;
      elsif old.status::text = 'range_pending_fleet_approval'
         and (new.range_approved_by is distinct from auth.uid()
              or new.range_decided_at is null) then
        raise exception 'Range approvals must record the approving fleet manager.';
      elsif old.status::text = 'fleet_approval_pending'
         and (new.quote_approved_by is distinct from auth.uid()
              or new.quote_decided_at is null) then
        raise exception 'Quote approvals must record the approving fleet manager.';
      elsif old.status::text = 'tow_pending_fleet_approval'
         and (new.tow_approved_by is distinct from auth.uid()
              or new.tow_decided_at is null) then
        raise exception 'Tow approvals must record the approving fleet manager.';
      end if;
    elsif (to_jsonb(new) -> 'range_approved_by') is distinct from (to_jsonb(old) -> 'range_approved_by')
       or (to_jsonb(new) -> 'range_decided_at') is distinct from (to_jsonb(old) -> 'range_decided_at')
       or (to_jsonb(new) -> 'quote_approved_by') is distinct from (to_jsonb(old) -> 'quote_approved_by')
       or (to_jsonb(new) -> 'quote_decided_at') is distinct from (to_jsonb(old) -> 'quote_decided_at')
       or (to_jsonb(new) -> 'tow_approved_by') is distinct from (to_jsonb(old) -> 'tow_approved_by')
       or (to_jsonb(new) -> 'tow_decided_at') is distinct from (to_jsonb(old) -> 'tow_decided_at')
       or (to_jsonb(new) -> 'cancel_reason') is distinct from (to_jsonb(old) -> 'cancel_reason')
       or (to_jsonb(new) -> 'cancelled_by') is distinct from (to_jsonb(old) -> 'cancelled_by')
       or (to_jsonb(new) -> 'fleet_decision_reason') is distinct from (to_jsonb(old) -> 'fleet_decision_reason') then
      raise exception 'Fleet managers must approve or decline with a status transition.';
    end if;
    return new;
  end if;
  if public.current_role()::text in ('support_agent', 'admin') then
    return new;
  end if;
  if old.status::text in ('range_pending_fleet_approval', 'fleet_approval_pending', 'tow_pending_fleet_approval')
     and new.status::text is distinct from old.status::text
     and new.status::text <> 'cancelled' then
    raise exception 'This job is awaiting a fleet manager decision — only they can move it forward.';
  end if;
  return new;
end;
$$;

-- ============================================================
-- 2. rpc_fleet_decide_job — atomic approve/decline.
--    Returns false (no-op) when the job is not at a pending gate, e.g. a
--    stale double-click; raises when the caller is not this fleet's manager.
-- ============================================================

create function public.rpc_fleet_decide_job(p_job_id uuid, p_decision text, p_reason text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  j public.jobs%rowtype;
  v_now timestamptz := now();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null or public.current_role()::text is distinct from 'fleet_manager' then
    raise exception 'Only a fleet manager can decide this job' using errcode = '42501';
  end if;
  if p_decision not in ('approve', 'decline') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;

  select * into j from public.jobs where id = p_job_id for update;
  if not found or j.fleet_id is null or j.fleet_id is distinct from public.current_fleet_id() then
    raise exception 'Job not found in your fleet' using errcode = '42501';
  end if;
  if j.status::text not in ('range_pending_fleet_approval', 'fleet_approval_pending', 'tow_pending_fleet_approval') then
    return false;
  end if;

  perform set_config('app.fleet_decide', 'on', true);

  if p_decision = 'decline' then
    update public.jobs
      set status = 'cancelled', cancel_reason = v_reason, cancelled_by = 'fleet_manager',
          fleet_decision_reason = v_reason
      where id = j.id;
  elsif j.status::text = 'range_pending_fleet_approval' then
    update public.jobs
      set status = 'range_accepted', range_accepted_at = v_now,
          range_approved_by = auth.uid(), range_decided_at = v_now
      where id = j.id;
    -- ADR-12 priority-2 fallback (0020/0021): remote-estimate range approval dispatches the tow.
    if j.request_type::text = 'tow_and_repair' and j.released_to_towing_companies is true then
      perform public.create_tow_for_remote_estimate(j.id);
    end if;
  else
    if j.status::text = 'fleet_approval_pending' then
      update public.jobs
        set status = 'accepted', quote_approved_by = auth.uid(), quote_decided_at = v_now
        where id = j.id;
    else
      update public.jobs
        set status = 'accepted', tow_approved_by = auth.uid(), tow_decided_at = v_now
        where id = j.id;
    end if;
    update public.quotes set status = 'accepted'
      where id = (
        select q.id from public.quotes q
        where q.job_id = j.id and q.status::text = 'pending'
        order by q.created_at desc limit 1
      );
  end if;

  perform set_config('app.fleet_decide', '', true);
  return true;
end;
$$;

revoke all on function public.rpc_fleet_decide_job(uuid, text, text) from public, anon;
grant execute on function public.rpc_fleet_decide_job(uuid, text, text) to authenticated;

-- ============================================================
-- 3. account_requests
-- ============================================================

alter table public.account_requests add column consented_at timestamptz;
update public.account_requests set consented_at = created_at where consented_at is null;

create index account_requests_updated_at_idx on public.account_requests (updated_at);

create or replace function public.submit_account_request(
  p_type text, p_name text, p_phone text, p_company text, p_extra text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  -- ponytail: one global bucket; per-IP limiting needs the edge, add if abused.
  if (select count(*) from public.account_requests
      where updated_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many requests, try again later.' using errcode = '54000';
  end if;

  -- First submission wins; a repeat only bumps updated_at (no overwrite of someone else's entry).
  insert into public.account_requests (type, name, phone, company, extra, consented_at)
  values (p_type, btrim(p_name), p_phone, btrim(coalesce(p_company, '')), btrim(coalesce(p_extra, '')), now())
  on conflict (type, phone) do update set updated_at = now();
end;
$$;

do $$
begin
  create extension if not exists pg_cron;

  perform cron.schedule(
    'account_requests_retention',
    '37 3 * * *',
    $cron$delete from public.account_requests where created_at < now() - interval '180 days'$cron$
  );
exception when others then
  raise warning 'pg_cron unavailable (%), skipping account_requests retention — schedule it manually', sqlerrm;
end;
$$;
