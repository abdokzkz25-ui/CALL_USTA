-- Active fleet inventory, filled from the approved application's truck list.
-- account_request_trucks stays as the untouched application snapshot.

-- ============================================================
-- 1. Tables. Depot coordinates are addresses, never live GPS.
-- ============================================================
create table public.fleet_depots (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  address text not null check (char_length(btrim(address)) between 1 and 240),
  latitude numeric(9, 6) not null check (latitude between -90 and 90),
  longitude numeric(9, 6) not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  unique (fleet_id, id) -- target of the same-fleet foreign key below
);
create unique index fleet_depots_identity_idx
  on public.fleet_depots (fleet_id, lower(name), lower(address));

create table public.fleet_vehicles (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets(id) on delete cascade,
  depot_id uuid not null,
  plate text not null check (char_length(btrim(plate)) between 1 and 32),
  plate_key text not null generated always as (upper(regexp_replace(plate, '\s', '', 'g'))) stored,
  truck_type text not null check (char_length(btrim(truck_type)) between 1 and 60),
  make text check (char_length(make) <= 60),
  model text check (char_length(model) <= 60),
  year smallint check (year between 1950 and 2100),
  assigned_driver_id uuid,
  archived_at timestamptz,
  source_request_id uuid references public.account_requests(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (fleet_id, plate_key),
  unique (assigned_driver_id), -- one truck per driver; archiving requires unassigning
  check (archived_at is null or assigned_driver_id is null),
  -- Depot and driver must belong to the same fleet, enforced by the database.
  foreign key (fleet_id, depot_id) references public.fleet_depots (fleet_id, id),
  foreign key (fleet_id, assigned_driver_id) references public.fleet_drivers (fleet_id, driver_id)
    on delete set null (assigned_driver_id)
);
create index fleet_vehicles_depot_idx on public.fleet_vehicles (fleet_id, depot_id);
create index fleet_vehicles_driver_idx on public.fleet_vehicles (fleet_id, assigned_driver_id);
create index fleet_vehicles_request_idx on public.fleet_vehicles (source_request_id);

-- ============================================================
-- 2. Access. No delete and no direct insert: vehicles are archived, and
--    adding goes through import_fleet_vehicles.
-- ============================================================
alter table public.fleet_depots enable row level security;
alter table public.fleet_vehicles enable row level security;
revoke all on public.fleet_depots, public.fleet_vehicles from public, anon, authenticated;
grant select on public.fleet_depots, public.fleet_vehicles to authenticated;
grant update (name, address, latitude, longitude) on public.fleet_depots to authenticated;
grant update (depot_id, plate, truck_type, make, model, year, assigned_driver_id, archived_at)
  on public.fleet_vehicles to authenticated;
grant all on public.fleet_depots, public.fleet_vehicles to service_role;

create function public.is_approved_fleet_manager(p_fleet_id uuid)
returns boolean
language sql security definer stable
set search_path = ''
as $$
  select coalesce(
    public.current_role()::text = 'fleet_manager'
    and public.current_fleet_id() = p_fleet_id
    and exists (select 1 from public.fleets f where f.id = p_fleet_id and f.status = 'approved'),
    false);
$$;
revoke all on function public.is_approved_fleet_manager(uuid) from public, anon;
grant execute on function public.is_approved_fleet_manager(uuid) to authenticated;

create policy "fleet_depots: manager or admin reads"
  on public.fleet_depots for select to authenticated
  using (
    (select public.current_role())::text = 'admin'
    or ((select public.current_role())::text = 'fleet_manager' and fleet_id = (select public.current_fleet_id()))
  );
create policy "fleet_depots: approved manager updates own"
  on public.fleet_depots for update to authenticated
  using (public.is_approved_fleet_manager(fleet_id))
  with check (public.is_approved_fleet_manager(fleet_id));

create policy "fleet_vehicles: manager, admin or assigned driver reads"
  on public.fleet_vehicles for select to authenticated
  using (
    (select public.current_role())::text = 'admin'
    or ((select public.current_role())::text = 'fleet_manager' and fleet_id = (select public.current_fleet_id()))
    or ((select public.current_role())::text = 'driver' and assigned_driver_id = (select auth.uid()))
  );
create policy "fleet_vehicles: approved manager updates own"
  on public.fleet_vehicles for update to authenticated
  using (public.is_approved_fleet_manager(fleet_id))
  with check (public.is_approved_fleet_manager(fleet_id));

-- ============================================================
-- 3. One import path for approval, backfill, CSV upload and manual add.
--    All-or-nothing: a duplicate plate raises 23505 and nothing is saved.
-- ============================================================
create function public.add_fleet_vehicles(p_fleet_id uuid, p_rows jsonb, p_request_id uuid default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.fleet_depots (fleet_id, name, address, latitude, longitude)
  select distinct on (lower(btrim(r.depot_name)), lower(btrim(r.depot_address)))
    p_fleet_id, btrim(r.depot_name), btrim(r.depot_address), r.depot_latitude, r.depot_longitude
  from jsonb_to_recordset(p_rows) as r(
    depot_name text, depot_address text, depot_latitude numeric, depot_longitude numeric)
  order by lower(btrim(r.depot_name)), lower(btrim(r.depot_address))
  on conflict (fleet_id, lower(name), lower(address)) do nothing;

  insert into public.fleet_vehicles
    (fleet_id, depot_id, plate, truck_type, make, model, year, source_request_id)
  select p_fleet_id, d.id, btrim(r.plate), btrim(r.truck_type),
    nullif(btrim(r.make), ''), nullif(btrim(r.model), ''), r.year, p_request_id
  from jsonb_to_recordset(p_rows) as r(
    plate text, truck_type text, make text, model text, year smallint,
    depot_name text, depot_address text)
  left join public.fleet_depots d
    on d.fleet_id = p_fleet_id
   and lower(d.name) = lower(btrim(r.depot_name))
   and lower(d.address) = lower(btrim(r.depot_address));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.add_fleet_vehicles(uuid, jsonb, uuid) from public, anon, authenticated;

create function public.import_fleet_vehicles(p_rows jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_fleet_id uuid := public.current_fleet_id();
begin
  if not public.is_approved_fleet_manager(v_fleet_id) then
    raise exception 'Approved fleet manager required.' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Invalid vehicle list.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Invalid vehicle list.' using errcode = '22023';
  end if;
  return public.add_fleet_vehicles(v_fleet_id, p_rows);
end;
$$;
revoke all on function public.import_fleet_vehicles(jsonb) from public, anon;
grant execute on function public.import_fleet_vehicles(jsonb) to authenticated;

create function public.import_request_vehicles(p_request_id uuid)
returns integer
language sql security definer
set search_path = ''
as $$
  select public.add_fleet_vehicles(r.fleet_id, jsonb_agg(to_jsonb(t) order by t.row_number), r.id)
  from public.account_requests r
  join public.account_request_trucks t on t.request_id = r.id
  where r.id = p_request_id and r.fleet_id is not null
  group by r.id, r.fleet_id;
$$;
revoke all on function public.import_request_vehicles(uuid) from public, anon, authenticated;

-- ============================================================
-- 4. Signed-out applicants now create a login with the request. Confirming
--    the email proves ownership, and only then is the request linked.
--    The metadata flag keeps ordinary signups from being turned into fleets
--    by someone else's application.
-- ============================================================
create function public.claim_fleet_request_on_confirm()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.account_requests;
  v_fleet_id uuid;
begin
  if coalesce(new.raw_user_meta_data ->> 'fleet_application', '') <> 'true' then
    return new;
  end if;
  begin
    perform 1 from public.profiles
    where id = new.id and role = 'driver' and not role_chosen
      and fleet_id is null and account_status = 'active'
    for update;
    if not found then return new; end if;

    select * into v_request from public.account_requests
    where type = 'filo' and review_status = 'pending' and fleet_id is null
      and created_by is null and lower(email) = lower(new.email)
    order by created_at desc limit 1
    for update;
    if not found then return new; end if;

    insert into public.fleets (name, billing_contact_name, billing_contact_email, status)
    values (v_request.company, v_request.name, v_request.email, 'pending')
    returning id into v_fleet_id;

    perform set_config('callusta.internal_trusted_call', 'true', true);
    update public.profiles
    set role = 'fleet_manager', fleet_id = v_fleet_id, role_chosen = true,
        full_name = coalesce(full_name, v_request.name)
    where id = new.id;
    perform set_config('callusta.internal_trusted_call', 'false', true);

    update public.account_requests
    set fleet_id = v_fleet_id, created_by = new.id
    where id = v_request.id;
  exception when others then
    -- Never block email confirmation; staff still see the request as unlinked.
    raise warning 'fleet request link failed: %', sqlstate;
  end;
  return new;
end;
$$;
revoke all on function public.claim_fleet_request_on_confirm() from public, anon, authenticated;

create trigger on_auth_user_confirmed_claim_fleet
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.claim_fleet_request_on_confirm();

-- ============================================================
-- 5. Resubmission, and approval that imports the truck list atomically.
-- ============================================================
create or replace function public.submit_fleet_account_request(
  p_name text,
  p_phone text,
  p_company text,
  p_email text,
  p_truck_count integer,
  p_inventory jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_fleet_id uuid;
  v_fleet public.fleets;
  v_row jsonb;
  v_index integer := 0;
  v_uid uuid := auth.uid();
  v_role public.app_role;
  v_profile_fleet uuid;
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120
     or p_company is null or char_length(btrim(p_company)) not between 1 and 120
     or p_phone is null or p_phone !~ '^0?5[0-9]{9}$'
     or p_email is null or char_length(p_email) > 254
     or p_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or p_truck_count is null
     or p_truck_count not between 1 and 500
     or p_inventory is null
     or jsonb_typeof(p_inventory) <> 'array'
     or jsonb_array_length(p_inventory) <> p_truck_count then
    raise exception 'Invalid fleet application.' using errcode = '22023';
  end if;
  if (select count(*) from public.account_requests where updated_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many requests, try again later.' using errcode = '54000';
  end if;

  -- A signed-in owner of the same confirmed email may replace a request that
  -- never got linked to an account (phone numbers are unique per type).
  if v_uid is not null then
    delete from public.account_requests r
    using auth.users u
    where r.type = 'filo' and r.phone = p_phone and r.fleet_id is null
      and r.review_status <> 'blocked'
      and u.id = v_uid and u.email_confirmed_at is not null
      and lower(r.email) = lower(u.email);
  end if;

  insert into public.account_requests (
    type, name, phone, company, extra, email, created_by, consented_at
  ) values (
    'filo', btrim(p_name), p_phone, btrim(p_company), p_truck_count::text,
    lower(btrim(p_email)), v_uid, now()
  )
  on conflict (type, phone) do nothing
  returning id, fleet_id into v_request_id, v_fleet_id;

  if v_request_id is null then
    raise exception 'A fleet request already exists for this phone number.' using errcode = '23505';
  end if;

  delete from public.account_request_trucks where request_id = v_request_id;
  for v_row in select value from jsonb_array_elements(p_inventory)
  loop
    v_index := v_index + 1;
    insert into public.account_request_trucks (
      request_id, row_number, plate, truck_type, make, model, year,
      depot_name, depot_address, depot_latitude, depot_longitude
    ) values (
      v_request_id, v_index,
      btrim(v_row ->> 'plate'), btrim(v_row ->> 'truck_type'),
      nullif(btrim(v_row ->> 'make'), ''), nullif(btrim(v_row ->> 'model'), ''),
      nullif(v_row ->> 'year', '')::smallint,
      btrim(v_row ->> 'depot_name'), btrim(v_row ->> 'depot_address'),
      (v_row ->> 'depot_latitude')::numeric, (v_row ->> 'depot_longitude')::numeric
    );
  end loop;

  if v_uid is not null then
    select role, fleet_id into v_role, v_profile_fleet
    from public.profiles where id = v_uid for update;
    if public.current_role() <> 'driver' or v_role <> 'driver' or v_profile_fleet is not null then
      raise exception 'Sign out or use a driver account without a fleet to submit this application.' using errcode = '42501';
    end if;
    v_fleet := public.create_fleet_self_serve(
      btrim(p_company), null, btrim(p_name), lower(btrim(p_email)), null
    );
    v_fleet_id := v_fleet.id;
    update public.account_requests set fleet_id = v_fleet_id where id = v_request_id;
  end if;

  return v_request_id;
end;
$$;

create or replace function public.admin_review_fleet_request(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_fleet_id uuid;
begin
  if v_actor is null or public.current_role() not in ('admin', 'support_agent') then
    raise exception 'Staff role required.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'blocked')
     or p_reason is null or char_length(btrim(p_reason)) > 500
     or (p_decision = 'blocked' and char_length(btrim(p_reason)) = 0) then
    raise exception 'Invalid review decision.' using errcode = '22023';
  end if;

  select fleet_id into v_fleet_id
  from public.account_requests
  where id = p_request_id and type = 'filo' and review_status = 'pending'
  for update;
  if not found then
    raise exception 'Pending fleet request not found or already reviewed.' using errcode = 'P0002';
  end if;

  if p_decision = 'approved' and v_fleet_id is null then
    raise exception 'The applicant has not confirmed their email yet.' using errcode = 'UC001';
  end if;

  update public.account_requests
  set review_status = p_decision, reviewed_by = v_actor,
      reviewed_at = now(), review_note = nullif(btrim(p_reason), '')
  where id = p_request_id;

  if v_fleet_id is not null then
    update public.fleets
    set status = p_decision::public.fleet_status,
        reviewed_by = v_actor, reviewed_at = now(), review_note = nullif(btrim(p_reason), '')
    where id = v_fleet_id and status = 'pending';
    if p_decision = 'approved' then
      perform public.import_request_vehicles(p_request_id);
    end if;
  end if;
end;
$$;

-- ============================================================
-- 6. 20261217132000 dropped the provider-profile inserts from
--    set_initial_role (0030). Restore them, keep the suspended check.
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
  if public.current_role() is null then
    raise exception 'Active account required.' using errcode = '42501';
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

insert into public.mechanic_profiles (id)
select id from public.profiles where role = 'mechanic' and anonymized_at is null
on conflict (id) do nothing;
insert into public.towing_company_profiles (id)
select id from public.profiles where role = 'towing_company' and anonymized_at is null
  -- tow drivers belong to someone else's company and have no company row
  and not exists (select 1 from public.tow_company_members m where m.user_id = profiles.id)
on conflict (id) do nothing;

-- ============================================================
-- 7. Backfill: requests approved before this import existed. Pending,
--    blocked and unlinked requests are left alone.
-- ============================================================
select public.import_request_vehicles(id)
from public.account_requests
where type = 'filo' and review_status = 'approved' and fleet_id is not null;

-- ============================================================
-- 8. current_role() is NULL for suspended accounts, and `NULL <> 'admin'` is
--    not true, so every "if current_role() <> ... then raise" guard let them
--    through (including the admin RPCs). Make all of those guards fail closed.
-- ============================================================
do $fix$
declare
  v_fn record;
  v_def text;
begin
  for v_fn in
    select p.oid from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.prosrc ~ 'current_role\(\)(::text)? *(<>|not in)'
  loop
    v_def := pg_catalog.pg_get_functiondef(v_fn.oid);
    v_def := regexp_replace(v_def, 'current_role\(\)(::text)? *<>', 'current_role()\1 is distinct from', 'g');
    v_def := regexp_replace(v_def, 'public\.current_role\(\)(::text)? *not in', 'coalesce(public.current_role()::text, '''') not in', 'g');
    execute v_def;
  end loop;
end;
$fix$;
