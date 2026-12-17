-- T-02: claim a tow and assign its driver only through owner-checked RPCs.

drop policy "jobs: towing_company claims open tow job" on public.jobs;

create function public.prevent_tow_assignment_bypass()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or public.current_role()::text in ('support_agent', 'admin')
     or pg_catalog.current_setting('app.tow_assignment', true) = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.towing_company_id is not null
       or new.tow_truck_id is not null
       or new.tow_driver_id is not null then
      raise exception 'Tow assignments must use the authorized towing RPC.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.towing_company_id is distinct from old.towing_company_id
     or new.tow_truck_id is distinct from old.tow_truck_id
     or new.tow_driver_id is distinct from old.tow_driver_id then
    raise exception 'Tow assignments must use the authorized towing RPC.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_tow_assignment_bypass() from public, anon, authenticated;

create trigger jobs_prevent_tow_assignment_bypass
  before insert or update on public.jobs
  for each row execute function public.prevent_tow_assignment_bypass();

create function public.rpc_claim_tow(p_job_id uuid, p_truck_id uuid)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid := auth.uid();
  v_job public.jobs%rowtype;
begin
  if v_company_id is null
     or public.current_role()::text is distinct from 'towing_company'
     or not public.is_tow_company_owner(v_company_id) then
    raise exception 'Only an active towing company owner can claim a tow.'
      using errcode = '42501';
  end if;

  perform 1
  from public.tow_trucks t
  where t.id = p_truck_id
    and t.company_id = v_company_id
    and t.active
  for update;
  if not found then
    raise exception 'Active company truck not found.' using errcode = '22023';
  end if;

  select * into v_job
  from public.jobs j
  where j.id = p_job_id
  for update;
  if not found
     or v_job.status::text <> 'requested'
     or v_job.request_type::text <> 'tow_only'
     or v_job.released_to_towing_companies is not true
     or v_job.towing_company_id is not null then
    raise exception 'Tow is no longer available.' using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('app.tow_assignment', 'on', true);
  update public.jobs
  set towing_company_id = v_company_id,
      tow_truck_id = p_truck_id
  where id = p_job_id
  returning * into v_job;
  perform pg_catalog.set_config('app.tow_assignment', '', true);

  return v_job;
end;
$$;

create function public.rpc_assign_tow_driver(p_job_id uuid, p_driver_id uuid)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid := auth.uid();
  v_job public.jobs%rowtype;
begin
  if v_company_id is null
     or public.current_role()::text is distinct from 'towing_company'
     or not public.is_tow_company_owner(v_company_id) then
    raise exception 'Only an active towing company owner can assign drivers.'
      using errcode = '42501';
  end if;

  select * into v_job
  from public.jobs j
  where j.id = p_job_id
    and j.towing_company_id = v_company_id
  for update;
  if not found then
    raise exception 'Job not found in your towing company.' using errcode = '42501';
  end if;
  if v_job.status::text in ('completed', 'cancelled') then
    raise exception 'A completed or cancelled tow cannot be assigned.' using errcode = 'P0001';
  end if;

  perform 1
  from public.tow_company_members m
  where m.company_id = v_company_id
    and m.user_id = p_driver_id
    and m.role = 'driver'
    and m.active
  for share;
  if not found then
    raise exception 'Active driver not found in your towing company.' using errcode = '22023';
  end if;

  perform pg_catalog.set_config('app.tow_assignment', 'on', true);
  update public.jobs
  set tow_driver_id = p_driver_id
  where id = p_job_id
  returning * into v_job;
  perform pg_catalog.set_config('app.tow_assignment', '', true);

  return v_job;
end;
$$;

revoke all on function public.rpc_claim_tow(uuid, uuid) from public, anon;
revoke all on function public.rpc_assign_tow_driver(uuid, uuid) from public, anon;
grant execute on function public.rpc_claim_tow(uuid, uuid) to authenticated;
grant execute on function public.rpc_assign_tow_driver(uuid, uuid) to authenticated;
