-- After a tow_and_repair tow, 0021 created the follow-up repair as 'requested'
-- with the mechanic already assigned. Nobody could continue it: it was not in
-- the open pool (that needs no mechanic) and claim_job raised 'lost_race' for
-- the same reason. The truck is at the mechanic's shop at this point, so the
-- repair now starts at the assessment step. Otherwise the body matches 0021.
create or replace function public.create_followup_repair_job(completed_tow_job_id uuid)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  orig public.jobs%rowtype;
  new_id uuid;
begin
  select * into orig from public.jobs where id = completed_tow_job_id;
  if orig.id is null then
    raise exception 'Job not found';
  end if;
  if orig.request_type <> 'tow_and_repair' then
    raise exception 'Not a tow_and_repair job — nothing to follow up';
  end if;
  if orig.status <> 'completed' then
    raise exception 'Tow leg is not completed yet';
  end if;
  if auth.uid() is not null
     and not (coalesce(orig.mechanic_id = auth.uid(), false) or coalesce(orig.towing_company_id = auth.uid(), false)) then
    raise exception 'Only the assigned provider can trigger the follow-up repair job';
  end if;
  select id into new_id from public.jobs where related_job_id = orig.id limit 1;
  if new_id is not null then
    return new_id;
  end if;

  insert into public.jobs (
    driver_id, fleet_id, status, category, subcategory, description,
    photos, videos, blocking_traffic, mobility, request_type,
    related_job_id, lat, lng, mechanic_id, repair_location
  )
  values (
    orig.driver_id, orig.fleet_id,
    (case when orig.mechanic_id is null then 'requested' else 'on_site_assessment' end)::public.job_status,
    orig.category, orig.subcategory, orig.description,
    orig.photos, orig.videos, false, 'moves', 'repair',
    orig.id, coalesce(orig.dropoff_lat, orig.lat), coalesce(orig.dropoff_lng, orig.lng), orig.mechanic_id,
    (case when orig.mechanic_id is null then null else 'shop' end)::public.repair_location
  )
  returning id into new_id;

  return new_id;
end;
$$;
