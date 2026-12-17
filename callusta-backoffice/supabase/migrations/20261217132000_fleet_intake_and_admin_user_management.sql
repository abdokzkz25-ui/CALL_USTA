-- Fleet CSV intake and admin account directory/actions.

-- The public fleet request is an application lead; a signed-in driver also
-- gets a pending fleet row so the existing approval gate remains authoritative.
alter table public.account_requests
  add column email text,
  add column created_by uuid references public.profiles(id) on delete set null,
  add column fleet_id uuid references public.fleets(id) on delete set null,
  add column review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'blocked')),
  add column reviewed_by uuid references public.profiles(id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text check (review_note is null or char_length(review_note) <= 500);

create table public.account_request_trucks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_requests(id) on delete cascade,
  row_number integer not null check (row_number > 0),
  plate text not null check (char_length(plate) between 1 and 32),
  truck_type text not null check (char_length(truck_type) between 1 and 60),
  make text check (make is null or char_length(make) <= 60),
  model text check (model is null or char_length(model) <= 60),
  year smallint check (year is null or year between 1950 and 2100),
  depot_name text not null check (char_length(depot_name) between 1 and 120),
  depot_address text not null check (char_length(depot_address) between 1 and 240),
  depot_latitude numeric(9, 6) not null check (depot_latitude between -90 and 90),
  depot_longitude numeric(9, 6) not null check (depot_longitude between -180 and 180),
  created_at timestamptz not null default now(),
  unique (request_id, row_number),
  unique (request_id, plate)
);
create unique index account_request_trucks_plate_ci_idx
  on public.account_request_trucks (request_id, lower(plate));

alter table public.account_request_trucks enable row level security;
revoke all on public.account_request_trucks from anon, authenticated;
grant select on public.account_request_trucks to authenticated;
create policy "account_request_trucks: staff read"
  on public.account_request_trucks for select to authenticated
  using (public.current_role() in ('support_agent', 'admin'));

create index account_requests_fleet_status_idx
  on public.account_requests (review_status, created_at desc)
  where type = 'filo';
create index account_request_trucks_request_id_idx
  on public.account_request_trucks (request_id, row_number);

-- Keep the wider staff read used by account-request review scoped away from
-- the account directory. Support can see pending fleet-linked contacts only.
drop policy "profiles: support/admin read all" on public.profiles;
create policy "profiles: admin reads all"
  on public.profiles for select to authenticated
  using (public.current_role() = 'admin');
create policy "profiles: support reads pending fleet contacts"
  on public.profiles for select to authenticated
  using (
    public.current_role() = 'support_agent'
    and fleet_id is not null
    and exists (
      select 1 from public.fleets f
      where f.id = profiles.fleet_id and f.status = 'pending'
    )
  );

alter table public.profiles
  add column account_status text not null default 'active'
    check (account_status in ('active', 'suspended'));
alter table public.profiles add column anonymized_at timestamptz;

-- Make the database role helper fail closed for suspended sessions too.
create or replace function public.current_role()
returns public.app_role
language sql security definer stable
set search_path = public
as $$
  select role from public.profiles
  where id = auth.uid() and account_status = 'active';
$$;

create or replace function public.current_fleet_id()
returns uuid
language sql security definer stable
set search_path = public
as $$
  select fleet_id from public.profiles
  where id = auth.uid() and account_status = 'active';
$$;

-- Close owner-policy paths too, so an already-issued JWT cannot keep using
-- profile-owned rows after suspension or anonymization.
alter policy "profiles: owner updates own" on public.profiles
  using (id = auth.uid() and public.current_role() is not null)
  with check (id = auth.uid() and public.current_role() is not null);
alter policy "mechanic_profiles: owner manages own" on public.mechanic_profiles
  using (id = auth.uid() and public.current_role() = 'mechanic')
  with check (id = auth.uid() and public.current_role() = 'mechanic');
alter policy "vehicles: owner manages own" on public.vehicles
  using (driver_id = auth.uid() and public.current_role() = 'driver')
  with check (driver_id = auth.uid() and public.current_role() = 'driver');
alter policy "jobs: driver manages own" on public.jobs
  using (driver_id = auth.uid() and public.current_role() = 'driver')
  with check (driver_id = auth.uid() and public.current_role() = 'driver');
alter policy "jobs: mechanic reads/updates assigned" on public.jobs
  using (mechanic_id = auth.uid() and public.current_role() = 'mechanic');
alter policy "jobs: mechanic updates assigned" on public.jobs
  using (mechanic_id = auth.uid() and public.current_role() = 'mechanic')
  with check (mechanic_id = auth.uid() and public.current_role() = 'mechanic');
alter policy "towing_company_profiles: owner manages own" on public.towing_company_profiles
  using (id = auth.uid() and public.current_role() = 'towing_company')
  with check (id = auth.uid() and public.current_role() = 'towing_company');
alter policy "jobs: towing_company reads assigned" on public.jobs
  using (towing_company_id = auth.uid() and public.current_role() = 'towing_company');
alter policy "jobs: towing_company updates assigned" on public.jobs
  using (towing_company_id = auth.uid() and public.current_role() = 'towing_company')
  with check (towing_company_id = auth.uid() and public.current_role() = 'towing_company');
alter policy "jobs: assigned towing driver reads job" on public.jobs
  using (tow_driver_id = auth.uid() and public.current_role() = 'towing_company'
    and public.is_tow_member(towing_company_id));
alter policy "verification_reviews: owner reads own" on public.verification_reviews
  using (user_id = auth.uid() and public.current_role() is not null);
alter policy "agent_runs: owner reads own" on public.agent_runs
  using ((select auth.uid()) = user_id and public.current_role() is not null);
alter policy "ai_quota: owner reads own" on public.ai_quota
  using ((select auth.uid()) = user_id and public.current_role() is not null);
alter policy push_tokens_select_own on public.push_tokens
  using (user_id = (select auth.uid()) and public.current_role() is not null);
alter policy push_tokens_insert_own on public.push_tokens
  with check (user_id = (select auth.uid()) and public.current_role() is not null);
alter policy push_tokens_update_own on public.push_tokens
  using (user_id = (select auth.uid()) and public.current_role() is not null)
  with check (user_id = (select auth.uid()) and public.current_role() is not null);
alter policy push_tokens_delete_own on public.push_tokens
  using (user_id = (select auth.uid()) and public.current_role() is not null);

create or replace function public.is_tow_member(p_company_id uuid)
returns boolean
language sql security definer stable
set search_path = ''
as $$
  select auth.uid() is not null and public.current_role() = 'towing_company' and exists (
    select 1 from public.tow_company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid() and m.active
  );
$$;

create or replace function public.is_tow_company_owner(p_company_id uuid)
returns boolean
language sql security definer stable
set search_path = ''
as $$
  select auth.uid() is not null and public.current_role() = 'towing_company' and exists (
    select 1 from public.tow_company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid() and m.role = 'owner' and m.active
  );
$$;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_role() is null then
    raise exception 'Active account required.' using errcode = '42501';
  end if;
  insert into public.push_tokens (user_id, token, platform)
  values (auth.uid(), p_token, p_platform)
  on conflict (token) do update
    set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
end;
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function public.create_fleet_self_serve(
  p_fleet_name text,
  p_mc_dot_number text,
  p_billing_contact_name text,
  p_billing_contact_email text,
  p_payment_method_id uuid
)
returns public.fleets
language plpgsql security definer
set search_path = ''
as $$
declare
  new_fleet public.fleets;
begin
  if auth.uid() is null or public.current_role() <> 'driver' then
    raise exception 'Active driver account required.' using errcode = '42501';
  end if;
  if (select fleet_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'This account is already linked to a fleet.';
  end if;
  insert into public.fleets (name, mc_dot_number, billing_contact_name, billing_contact_email, payment_method_id, status)
  values (p_fleet_name, p_mc_dot_number, p_billing_contact_name, p_billing_contact_email, p_payment_method_id, 'pending')
  returning * into new_fleet;
  perform set_config('callusta.internal_trusted_call', 'true', true);
  update public.profiles set role = 'fleet_manager', fleet_id = new_fleet.id, role_chosen = true where id = auth.uid();
  perform set_config('callusta.internal_trusted_call', 'false', true);
  return new_fleet;
end;
$$;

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
  if v_uid is null or public.current_role() is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Active signed-in account required.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('driver', 'mechanic', 'towing_company') then
    raise exception 'Role must be driver, mechanic or towing_company.';
  end if;
  select role_chosen, role, fleet_id into v_chosen, v_role, v_fleet
  from public.profiles where id = v_uid for update;
  if not found or v_chosen or v_role not in ('driver', 'mechanic', 'towing_company') or v_fleet is not null then
    raise exception 'This account cannot change its role.' using errcode = '42501';
  end if;
  perform set_config('callusta.internal_trusted_call', 'true', true);
  update public.profiles set role = p_role::public.app_role, role_chosen = true
  where id = v_uid returning * into updated_profile;
  perform set_config('callusta.internal_trusted_call', 'false', true);
  return updated_profile;
end;
$$;

create table public.admin_user_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid not null,
  action text not null check (action in ('role_changed', 'suspended', 'restored', 'anonymized', 'delete_requested', 'delete_completed', 'delete_failed')),
  prior_role public.app_role,
  new_role public.app_role,
  prior_status text,
  new_status text,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.admin_user_audit enable row level security;
revoke all on public.admin_user_audit from anon, authenticated;
grant select on public.admin_user_audit to authenticated;
create policy "admin_user_audit: admins read"
  on public.admin_user_audit for select to authenticated
  using (public.current_role() = 'admin');

-- Role/status updates are narrow, audited, and serialized so two admins
-- cannot concurrently remove the last active administrator.
create or replace function public.admin_update_user(
  p_target_id uuid,
  p_role public.app_role,
  p_account_status text,
  p_reason text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old_role public.app_role;
  v_old_status text;
  v_anonymized_at timestamptz;
  v_active_admins integer;
  v_action text;
begin
  if v_actor is null or public.current_role() <> 'admin' then
    raise exception 'Admin role required.' using errcode = '42501';
  end if;
  if p_target_id is null or p_role is null
     or p_account_status not in ('active', 'suspended')
     or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Invalid account update.' using errcode = '22023';
  end if;
  if p_target_id = v_actor then
    raise exception 'Admins cannot change their own role or access.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(761904112);
  select role, account_status, anonymized_at into v_old_role, v_old_status, v_anonymized_at
  from public.profiles where id = p_target_id for update;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if v_anonymized_at is not null then
    raise exception 'Anonymized accounts cannot be restored or reassigned.' using errcode = '42501';
  end if;

  if v_old_role = 'admin' and v_old_status = 'active'
     and (p_role <> 'admin' or p_account_status <> 'active') then
    select count(*) into v_active_admins
    from public.profiles where role = 'admin' and account_status = 'active';
    if v_active_admins <= 1 then
      raise exception 'The last active admin cannot be demoted or suspended.' using errcode = '23514';
    end if;
  end if;

  update public.profiles
  set role = p_role, account_status = p_account_status
  where id = p_target_id;

  v_action := case
    when p_account_status = 'suspended' and v_old_status <> 'suspended' then 'suspended'
    when p_account_status = 'active' and v_old_status = 'suspended' then 'restored'
    when p_role <> v_old_role then 'role_changed'
    else 'role_changed'
  end;
  insert into public.admin_user_audit (
    actor_id, target_user_id, action, prior_role, new_role,
    prior_status, new_status, reason
  ) values (
    v_actor, p_target_id, v_action, v_old_role, p_role,
    v_old_status, p_account_status, btrim(p_reason)
  );
end;
$$;
revoke all on function public.admin_update_user(uuid, public.app_role, text, text) from public, anon;
grant execute on function public.admin_update_user(uuid, public.app_role, text, text) to authenticated;

-- Deletion impact is based on retained product history. A user with history
-- is anonymized and suspended; only a user with no linked business records
-- may be physically deleted from Auth.
create function public.admin_prepare_user_removal(p_target_id uuid, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_status text;
  v_fleet_id uuid;
  v_email text;
  v_blockers text[] := array[]::text[];
  v_mode text;
begin
  if v_actor is null or public.current_role() <> 'admin' then
    raise exception 'Admin role required.' using errcode = '42501';
  end if;
  if p_target_id is null or p_target_id = v_actor
     or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Invalid account removal.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(761904112);
  select role, account_status, fleet_id, email into v_role, v_status, v_fleet_id, v_email
  from public.profiles where id = p_target_id for update;
  if not found then raise exception 'Account not found.' using errcode = 'P0002'; end if;
  if v_role = 'admin' and v_status = 'active' then
    if (select count(*) from public.profiles where role = 'admin' and account_status = 'active') <= 1 then
      raise exception 'The last active admin cannot be removed.' using errcode = '23514';
    end if;
  end if;

  if v_fleet_id is not null then v_blockers := array_append(v_blockers, 'fleet_association'); end if;
  if exists (select 1 from public.vehicles where driver_id = p_target_id) then v_blockers := array_append(v_blockers, 'vehicles'); end if;
  if exists (select 1 from public.jobs where driver_id = p_target_id or mechanic_id = p_target_id
    or range_approved_by = p_target_id or quote_approved_by = p_target_id or tow_approved_by = p_target_id
    or handoff_mechanic_id = p_target_id or tow_driver_id = p_target_id or towing_company_id = p_target_id) then
    v_blockers := array_append(v_blockers, 'jobs');
  end if;
  if exists (select 1 from public.quotes where mechanic_id = p_target_id) then v_blockers := array_append(v_blockers, 'quotes'); end if;
  if exists (select 1 from public.reviews where author_id = p_target_id) then v_blockers := array_append(v_blockers, 'reviews'); end if;
  if exists (select 1 from public.chat_messages where sender_id = p_target_id) then v_blockers := array_append(v_blockers, 'messages'); end if;
  if exists (select 1 from public.mechanic_profiles where id = p_target_id) then v_blockers := array_append(v_blockers, 'mechanic_profile'); end if;
  if exists (select 1 from public.towing_company_profiles where id = p_target_id) then v_blockers := array_append(v_blockers, 'towing_profile'); end if;
  if exists (select 1 from public.fleet_drivers where driver_id = p_target_id) then v_blockers := array_append(v_blockers, 'fleet_membership'); end if;
  if exists (select 1 from public.fleet_invites where created_by = p_target_id or used_by = p_target_id) then v_blockers := array_append(v_blockers, 'fleet_invites'); end if;
  if exists (select 1 from public.verification_reviews where user_id = p_target_id or reviewed_by = p_target_id) then v_blockers := array_append(v_blockers, 'verification_reviews'); end if;
  if exists (select 1 from public.tow_company_members where user_id = p_target_id) then v_blockers := array_append(v_blockers, 'towing_membership'); end if;
  if exists (select 1 from public.support_tickets where subject_id = p_target_id or assigned_agent_id = p_target_id) then v_blockers := array_append(v_blockers, 'support_tickets'); end if;
  if exists (select 1 from public.account_requests where created_by = p_target_id) then v_blockers := array_append(v_blockers, 'account_requests'); end if;
  if exists (select 1 from storage.objects where owner_id = p_target_id::text) then v_blockers := array_append(v_blockers, 'uploaded_files'); end if;

  -- Suspend the profile before returning so role-gated RLS and web routes
  -- stop granting access while the Auth Admin operation runs.
  update public.profiles set account_status = 'suspended' where id = p_target_id;
  if cardinality(v_blockers) > 0 then
    v_mode := 'anonymize';
    update public.profiles
      set full_name = 'Deleted user', email = 'removed+' || p_target_id::text || '@privacy.invalid', phone = null,
          declared_fleet_name = null, declared_fleet_mc_dot = null, anonymized_at = now()
    where id = p_target_id;
    update public.account_requests
      set name = 'Deleted user', email = null,
          phone = '05' || lpad(floor(random() * 1000000000)::bigint::text, 9, '0'),
          updated_at = now()
      where created_by = p_target_id;
    insert into public.admin_user_audit (actor_id, target_user_id, action, prior_role, new_role, prior_status, new_status, reason)
    values (v_actor, p_target_id, 'anonymized', v_role, v_role, v_status, 'suspended', btrim(p_reason));
  else
    v_mode := 'delete';
    insert into public.admin_user_audit (actor_id, target_user_id, action, prior_role, new_role, prior_status, new_status, reason)
    values (v_actor, p_target_id, 'delete_requested', v_role, null, v_status, 'deleted', btrim(p_reason));
  end if;

  return jsonb_build_object('mode', v_mode, 'email', v_email, 'blockers', to_jsonb(v_blockers));
end;
$$;
revoke all on function public.admin_prepare_user_removal(uuid, text) from public, anon;
grant execute on function public.admin_prepare_user_removal(uuid, text) to authenticated;

create function public.admin_record_user_removal_result(p_target_id uuid, p_success boolean, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_role() <> 'admin' then
    raise exception 'Admin role required.' using errcode = '42501';
  end if;
  insert into public.admin_user_audit (actor_id, target_user_id, action, reason)
  values (auth.uid(), p_target_id, case when p_success then 'delete_completed' else 'delete_failed' end,
    left(coalesce(nullif(btrim(p_reason), ''), 'Auth account deletion'), 500));
end;
$$;
revoke all on function public.admin_record_user_removal_result(uuid, boolean, text) from public, anon;
grant execute on function public.admin_record_user_removal_result(uuid, boolean, text) to authenticated;

-- Accept a bounded, normalized truck inventory in the same transaction as
-- the fleet request. The upload is not stored as an executable/raw file.
create function public.submit_fleet_account_request(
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
revoke all on function public.submit_fleet_account_request(text, text, text, text, integer, jsonb) from public;
grant execute on function public.submit_fleet_account_request(text, text, text, text, integer, jsonb) to anon, authenticated;

create function public.admin_review_fleet_request(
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

  update public.account_requests
  set review_status = p_decision, reviewed_by = v_actor,
      reviewed_at = now(), review_note = nullif(btrim(p_reason), '')
  where id = p_request_id;

  if v_fleet_id is not null then
    update public.fleets
    set status = p_decision::public.fleet_status,
        reviewed_by = v_actor, reviewed_at = now(), review_note = nullif(btrim(p_reason), '')
    where id = v_fleet_id and status = 'pending';
  end if;
end;
$$;
revoke all on function public.admin_review_fleet_request(uuid, text, text) from public, anon;
grant execute on function public.admin_review_fleet_request(uuid, text, text) to authenticated;
