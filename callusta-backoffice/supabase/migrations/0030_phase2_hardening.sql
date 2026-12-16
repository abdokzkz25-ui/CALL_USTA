-- Phase 2 review hardening.
--   1. set_initial_role also creates the provider profile row.
--   2. jobs.fleet_id is forced from the driver's profile on insert.
--   3. Atomic claim / submit-quote / accept / decline RPCs (job + quote in one transaction).
--   4. Push producer: AFTER triggers call /api/push through pg_net, reading
--      push_url / push_secret from Vault. Missing secrets or pg_net = silent no-op.
-- Enum values are compared as ::text (55P04, see 0011).

-- ============================================================
-- 1. set_initial_role: same behaviour as 0025 + provider profile row.
--    mechanic_profiles / towing_company_profiles have defaults for every
--    NOT NULL column, so inserting just the id is enough.
-- ============================================================

create or replace function public.set_initial_role(p_role text)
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

  if p_role = 'mechanic' then
    insert into public.mechanic_profiles (id) values (v_uid) on conflict (id) do nothing;
  elsif p_role = 'towing_company' then
    insert into public.towing_company_profiles (id) values (v_uid) on conflict (id) do nothing;
  end if;

  return updated_profile;
end;
$$;

revoke execute on function public.set_initial_role(text) from public, anon;
grant execute on function public.set_initial_role(text) to authenticated;

-- ============================================================
-- 2. jobs.fleet_id comes from the driver's profile, never from the client.
-- ============================================================

create function public.force_job_fleet_id()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.fleet_id := (select p.fleet_id from public.profiles p where p.id = new.driver_id);
  return new;
end;
$$;

revoke execute on function public.force_job_fleet_id() from public, anon, authenticated;

create trigger before_jobs_force_fleet_id
  before insert or update of driver_id, fleet_id on public.jobs
  for each row execute function public.force_job_fleet_id();

-- ============================================================
-- 3. Atomic RPCs. 'lost_race' (P0001) = the status guard no longer matches.
-- ============================================================

-- p_kind mirrors the five client claim paths:
--   repair           mechanic claims a repair job with a price range
--   remote_estimate  mechanic gives a sight-unseen range on a tow_and_repair job (priority-2)
--   tow_quote        mechanic claims tow_and_repair and quotes the tow (priority-1, drop-off = own shop)
--   fallback_tow     towing-capable mechanic claims a released tow_only job and quotes
--   tow              towing company claims a tow_only job and quotes
-- Authorization repeats the claim RLS policies (0021) because this runs as the owner.
create function public.claim_job(
  p_job_id uuid,
  p_kind text,
  p_range_min numeric default null,
  p_range_max numeric default null,
  p_range_comment text default null,
  p_line_items jsonb default '[]',
  p_total numeric default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  j public.jobs%rowtype;
  mp public.mechanic_profiles%rowtype;
  v_fleet boolean;
begin
  if v_uid is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('repair', 'remote_estimate', 'tow_quote', 'fallback_tow', 'tow') then
    raise exception 'Unknown claim kind.' using errcode = '22023';
  end if;
  v_role := public.current_role()::text;
  if v_role is distinct from (case when p_kind = 'tow' then 'towing_company' else 'mechanic' end) then
    raise exception 'Your role cannot claim this job.' using errcode = '42501';
  end if;
  if p_kind in ('tow_quote', 'fallback_tow', 'tow') and (p_total is null or p_total < 0) then
    raise exception 'A quote total is required.' using errcode = '22023';
  end if;
  if p_kind in ('repair', 'remote_estimate') and (p_range_min is null or p_range_max is null or p_range_min > p_range_max) then
    raise exception 'A valid price range is required.' using errcode = '22023';
  end if;

  select * into j from public.jobs where id = p_job_id for update;
  if not found or j.status::text <> 'requested' then
    raise exception 'lost_race';
  end if;
  v_fleet := j.fleet_id is not null;

  if v_role = 'mechanic' then
    select * into mp from public.mechanic_profiles where id = v_uid;
  end if;

  if p_kind in ('repair', 'remote_estimate') then
    if j.mechanic_id is not null
       or not (
         (p_kind = 'repair' and j.request_type::text = 'repair')
         or (p_kind = 'remote_estimate' and j.request_type::text = 'tow_and_repair'
             and j.released_to_towing_companies is true and mp.shop_address is not null)
       ) then
      raise exception 'lost_race';
    end if;
    update public.jobs set
      mechanic_id = v_uid,
      status = (case when v_fleet then 'range_pending_fleet_approval' else 'range_proposed' end)::public.job_status,
      fleet_pending_since = case when v_fleet then now() else null end,
      price_range_min = p_range_min, price_range_max = p_range_max, range_comment = p_range_comment
    where id = j.id;
    return;
  end if;

  -- Tow claims: status + quote together.
  if p_kind = 'tow_quote' then
    if j.mechanic_id is not null or j.request_type::text <> 'tow_and_repair'
       or j.released_to_towing_companies is true or mp.offers_towing is not true then
      raise exception 'lost_race';
    end if;
    update public.jobs set
      mechanic_id = v_uid,
      status = (case when v_fleet then 'tow_pending_fleet_approval' else 'quoted' end)::public.job_status,
      fleet_pending_since = case when v_fleet then now() else null end,
      dropoff_address = mp.shop_address, dropoff_lat = mp.shop_lat, dropoff_lng = mp.shop_lng
    where id = j.id;
  elsif p_kind = 'fallback_tow' then
    if j.mechanic_id is not null or j.towing_company_id is not null or j.request_type::text <> 'tow_only'
       or j.released_to_towing_mechanics is not true or mp.offers_towing is not true then
      raise exception 'lost_race';
    end if;
    update public.jobs set
      mechanic_id = v_uid,
      status = (case when v_fleet then 'tow_pending_fleet_approval' else 'quoted' end)::public.job_status,
      fleet_pending_since = case when v_fleet then now() else null end
    where id = j.id;
  else
    if j.towing_company_id is not null or j.request_type::text <> 'tow_only'
       or j.released_to_towing_companies is not true then
      raise exception 'lost_race';
    end if;
    update public.jobs set
      towing_company_id = v_uid,
      status = (case when v_fleet then 'tow_pending_fleet_approval' else 'quoted' end)::public.job_status,
      fleet_pending_since = case when v_fleet then now() else null end
    where id = j.id;
  end if;

  insert into public.quotes (job_id, mechanic_id, towing_company_id, line_items, total, status)
  values (
    j.id,
    case when p_kind = 'tow' then null else v_uid end,
    case when p_kind = 'tow' then v_uid else null end,
    coalesce(p_line_items, '[]'::jsonb), p_total, 'pending'
  );
end;
$$;

revoke execute on function public.claim_job(uuid, text, numeric, numeric, text, jsonb, numeric) from public, anon;
grant execute on function public.claim_job(uuid, text, numeric, numeric, text, jsonb, numeric) to authenticated;

-- The assigned mechanic's quote after assessment; one quote per assessment (status guard).
create function public.submit_quote(p_job_id uuid, p_line_items jsonb, p_total numeric)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  j public.jobs%rowtype;
  v_fleet boolean;
begin
  if v_uid is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;
  if p_total is null or p_total < 0 then
    raise exception 'A quote total is required.' using errcode = '22023';
  end if;
  select * into j from public.jobs where id = p_job_id for update;
  if not found or j.mechanic_id is distinct from v_uid then
    raise exception 'Job not found.' using errcode = '42501';
  end if;
  if j.status::text <> 'on_site_assessment' then
    raise exception 'lost_race';
  end if;
  v_fleet := j.fleet_id is not null;

  update public.jobs set
    status = (case when v_fleet then 'fleet_approval_pending' else 'quoted' end)::public.job_status,
    fleet_pending_since = case when v_fleet then now() else null end
  where id = j.id;

  insert into public.quotes (job_id, mechanic_id, line_items, total, status)
  values (j.id, v_uid, coalesce(p_line_items, '[]'::jsonb), p_total, 'pending');
end;
$$;

revoke execute on function public.submit_quote(uuid, jsonb, numeric) from public, anon;
grant execute on function public.submit_quote(uuid, jsonb, numeric) to authenticated;

create function public.accept_quote(p_job_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  j public.jobs%rowtype;
  v_quote uuid;
begin
  if v_uid is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job_id for update;
  if not found or j.driver_id is distinct from v_uid then
    raise exception 'Job not found.' using errcode = '42501';
  end if;
  if j.status::text <> 'quoted' then
    raise exception 'lost_race';
  end if;
  select id into v_quote from public.quotes
    where job_id = j.id and status::text = 'pending'
    order by created_at desc limit 1;
  if v_quote is null then
    raise exception 'lost_race';
  end if;

  update public.jobs set status = 'accepted' where id = j.id;
  update public.quotes set status = 'accepted' where id = v_quote;
end;
$$;

revoke execute on function public.accept_quote(uuid) from public, anon;
grant execute on function public.accept_quote(uuid) to authenticated;

create function public.decline_quote(p_job_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  j public.jobs%rowtype;
  v_quote uuid;
begin
  if v_uid is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job_id for update;
  if not found or j.driver_id is distinct from v_uid then
    raise exception 'Job not found.' using errcode = '42501';
  end if;
  if j.status::text <> 'quoted' then
    raise exception 'lost_race';
  end if;
  select id into v_quote from public.quotes
    where job_id = j.id and status::text = 'pending'
    order by created_at desc limit 1;

  update public.jobs
    set status = 'cancelled', cancel_reason = p_reason, cancelled_by = 'driver'
    where id = j.id;
  update public.quotes set status = 'declined' where id = v_quote;
end;
$$;

revoke execute on function public.decline_quote(uuid, text) from public, anon;
grant execute on function public.decline_quote(uuid, text) to authenticated;

-- ============================================================
-- 4. Push producer. Owner setup: add Vault secrets 'push_url'
--    (https://<backoffice>/api/push) and 'push_secret' (= PUSH_WEBHOOK_SECRET).
-- ============================================================

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise warning 'pg_net unavailable (%), push notifications stay off until it is enabled', sqlerrm;
end;
$$;

-- Internal only: no grant to authenticated, or any user could push to anyone.
create function public.notify_push(p_user_ids uuid[], p_title text, p_body text, p_job_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := array_remove(p_user_ids, null);
  v_url text;
  v_secret text;
begin
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('user_ids', to_jsonb(v_ids), 'title', p_title, 'body', p_body,
                               'data', jsonb_build_object('jobId', p_job_id)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret)
  );
exception when others then
  -- Push is best-effort; it must never block the job/quote write.
  raise warning 'notify_push failed: %', sqlerrm;
end;
$$;

revoke execute on function public.notify_push(uuid[], text, text, uuid) from public, anon, authenticated;

create function public.push_on_job_status()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_provider uuid := coalesce(new.mechanic_id, new.towing_company_id);
begin
  -- 'quoted' is announced by the quotes trigger below.
  case new.status::text
    when 'range_proposed' then
      perform public.notify_push(array[new.driver_id], 'Usta bulundu', 'Bir usta fiyat aralığı önerdi.', new.id);
    when 'mechanic_en_route' then
      perform public.notify_push(array[new.driver_id], 'Usta yolda', 'Ustanız size doğru yola çıktı.', new.id);
    when 'completed' then
      perform public.notify_push(array[new.driver_id], 'İş tamamlandı', 'Talebiniz tamamlandı.', new.id);
    when 'range_accepted' then
      perform public.notify_push(array[v_provider], 'Fiyat aralığı onaylandı', 'Sürücü fiyat aralığını onayladı.', new.id);
    when 'accepted' then
      perform public.notify_push(array[v_provider], 'Teklif kabul edildi', 'Teklifiniz kabul edildi.', new.id);
    when 'cancelled' then
      if new.cancelled_by::text = 'driver' then
        perform public.notify_push(array[v_provider], 'İş iptal edildi', 'Sürücü talebi iptal etti.', new.id);
      else
        perform public.notify_push(array[new.driver_id], 'Talep iptal edildi', 'Talebiniz iptal edildi.', new.id);
      end if;
    else
      null;
  end case;
  return null;
end;
$$;

revoke execute on function public.push_on_job_status() from public, anon, authenticated;

create trigger after_jobs_status_push
  after update of status on public.jobs
  for each row
  when (old.status is distinct from new.status)
  execute function public.push_on_job_status();

create function public.push_on_quote_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  j record;
begin
  select driver_id, status::text as status into j from public.jobs where id = new.job_id;
  -- A quote still waiting on the fleet manager is not the driver's to act on yet.
  if found and j.status = 'quoted' then
    perform public.notify_push(array[j.driver_id], 'Yeni teklif', 'Talebiniz için yeni bir teklif geldi.', new.job_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.push_on_quote_insert() from public, anon, authenticated;

create trigger after_quotes_insert_push
  after insert on public.quotes
  for each row execute function public.push_on_quote_insert();
