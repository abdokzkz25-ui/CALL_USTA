-- Legal job moves, enforced by the database.
--
-- "jobs: driver manages own" (0002) and the "updates assigned" policies let a
-- participant write any column. A driver could complete their own job or assign
-- any mechanic; a mechanic could start and complete a job the driver never
-- accepted. 0002 flagged this as a pre-launch item.
--
-- The guard is SECURITY INVOKER on purpose: inside our security definer RPCs
-- current_user is the function owner, so accept_quote, claim_job, etc. are not
-- affected. Only direct writes from a signed-in client are checked.
-- Fleet managers deciding a pending gate are checked by 0028's guard instead.

create function public.guard_job_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_from text := old.status::text;
  v_to text := new.status::text;
  v_allowed text[];
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  v_role := public.current_role()::text;
  if v_role in ('support_agent', 'admin') then
    return new;
  end if;
  if v_role = 'fleet_manager'
     and v_from in ('range_pending_fleet_approval', 'fleet_approval_pending', 'tow_pending_fleet_approval') then
    return new;
  end if;

  if old.driver_id = v_uid then
    v_allowed := array[
      'status', 'updated_at', 'photos', 'videos', 'fleet_escalated_at',
      'released_to_towing_companies', 'released_to_towing_mechanics'
    ];
    -- Decision columns only change together with the decision itself.
    if v_to <> v_from then
      v_allowed := v_allowed || array['range_accepted_at', 'cancel_reason', 'cancelled_by'];
    end if;
    if v_to <> v_from and not (
      (v_from = 'range_proposed' and v_to = 'range_accepted')
      or (v_to = 'cancelled' and v_from <> 'completed' and new.cancelled_by::text = 'driver')
    ) then
      raise exception 'A driver cannot move a job from % to %.', v_from, v_to;
    end if;
  elsif old.mechanic_id = v_uid or old.towing_company_id = v_uid then
    v_allowed := array['status', 'updated_at', 'repair_location', 'tow_partner', 'tow_fee'];
    if v_to <> v_from and not (
      (v_from = 'range_accepted' and v_to = 'mechanic_en_route')
      or (v_from = 'mechanic_en_route' and v_to = 'on_site_assessment')
      or (v_from = 'accepted' and v_to = 'repairing')
      or (v_from = 'repairing' and v_to = 'completed')
    ) then
      raise exception 'A provider cannot move a job from % to %.', v_from, v_to;
    end if;
  else
    raise exception 'Only the people on this job can change it.';
  end if;

  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    raise exception 'This change to the job is not allowed.';
  end if;
  return new;
end;
$$;

-- Fires after before_jobs_fleet_gate_guard and before_jobs_force_fleet_id
-- (triggers run in name order), so it sees the final fleet_id.
create trigger before_jobs_update_guard
  before update on public.jobs
  for each row execute function public.guard_job_update();

-- Claiming goes through claim_job (0030), which checks role, pool and race.
drop policy "jobs: mechanic claims open job" on public.jobs;
-- 20261216214710 (atomic tow assignment) already removed this one.
drop policy if exists "jobs: towing_company claims open tow job" on public.jobs;
