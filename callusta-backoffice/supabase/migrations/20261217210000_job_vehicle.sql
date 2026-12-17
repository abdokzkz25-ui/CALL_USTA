-- The driver's vehicle reaches the people who work on it.
--
-- `vehicles` (0002) could only be read by its owner, so an usta or a towing
-- company never learned what they were driving out to.
--   1. Every new job gets a snapshot of the driver's vehicle: type, make, model
--      and year. Anyone who may read the job can read it, also before claiming.
--   2. The plate identifies a person, so it is not in the snapshot. Only the
--      provider on an open job and the driver's own fleet manager can read it.
--
-- Named by timestamp, not 0037: newer migrations already use timestamps, and
-- this one must run after them.

alter table public.vehicles
  add column type text check (type in ('tractor', 'truck', 'van', 'car', 'other'));

alter table public.jobs
  add column vehicle_id uuid references public.vehicles(id) on delete set null,
  add column vehicle jsonb;

-- Set by the database, never by the client. SECURITY DEFINER because follow-up
-- jobs are created while the usta, not the driver, is signed in. Later changes
-- by a client are already refused by guard_job_update (0032).
create function public.set_job_vehicle()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.vehicles%rowtype;
begin
  select * into v from public.vehicles
  where driver_id = new.driver_id
  order by created_at desc
  limit 1;
  new.vehicle_id := v.id;
  new.vehicle := case when v.id is not null then
    jsonb_build_object('type', v.type, 'make', v.make, 'model', v.model, 'year', v.year)
  end;
  return new;
end;
$$;

revoke execute on function public.set_job_vehicle() from public, anon, authenticated;

create trigger before_jobs_set_vehicle
  before insert on public.jobs
  for each row execute function public.set_job_vehicle();

create index jobs_vehicle_id_idx on public.jobs (vehicle_id);

create policy "vehicles: provider on an open job reads"
  on public.vehicles for select
  using (
    exists (
      select 1 from public.jobs j
      where j.vehicle_id = vehicles.id
        and (j.mechanic_id = auth.uid() or j.towing_company_id = auth.uid())
        and j.status::text not in ('completed', 'cancelled')
    )
  );

create policy "vehicles: fleet_manager reads own fleet's drivers"
  on public.vehicles for select
  using (
    public.current_role()::text = 'fleet_manager'
    and exists (
      select 1 from public.fleet_drivers fd
      where fd.driver_id = vehicles.driver_id and fd.fleet_id = public.current_fleet_id()
    )
  );
