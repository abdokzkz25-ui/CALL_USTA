-- T-01: towing fleet foundation. Company identity remains the towing
-- profile owner; drivers are separate profiles linked through memberships.

create table public.tow_company_members (
  company_id uuid not null references public.towing_company_profiles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'driver')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  constraint tow_company_members_owner_identity_check
    check (role <> 'owner' or user_id = company_id)
);

create unique index tow_company_members_one_owner_idx
  on public.tow_company_members (company_id)
  where role = 'owner';
create index tow_company_members_user_active_idx
  on public.tow_company_members (user_id, active);

create table public.tow_trucks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.towing_company_profiles(id) on delete cascade,
  plate text not null unique check (btrim(plate) <> ''),
  truck_type text not null check (truck_type in ('flatbed', 'wheel_lift', 'heavy')),
  capacity_kg integer check (capacity_kg is null or capacity_kg > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tow_trucks_company_active_idx on public.tow_trucks (company_id, active);

alter table public.jobs
  add column tow_truck_id uuid references public.tow_trucks(id) on delete set null,
  add column tow_driver_id uuid references public.profiles(id) on delete set null;

create index jobs_tow_truck_id_idx on public.jobs (tow_truck_id) where tow_truck_id is not null;
create index jobs_tow_driver_id_idx on public.jobs (tow_driver_id) where tow_driver_id is not null;

create function public.is_tow_member(p_company_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.tow_company_members m
    where m.company_id = p_company_id
      and m.user_id = auth.uid()
      and m.active
  );
$$;

create function public.is_tow_company_owner(p_company_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.tow_company_members m
    where m.company_id = p_company_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
      and m.active
  );
$$;

revoke all on function public.is_tow_member(uuid) from public, anon;
revoke all on function public.is_tow_company_owner(uuid) from public, anon;
grant execute on function public.is_tow_member(uuid) to authenticated;
grant execute on function public.is_tow_company_owner(uuid) to authenticated;

create function public.add_tow_company_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tow_company_members (company_id, user_id, role, active)
  values (new.id, new.id, 'owner', true)
  on conflict (company_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.add_tow_company_owner_membership() from public, anon, authenticated;

create trigger towing_company_profiles_add_owner_membership
  after insert on public.towing_company_profiles
  for each row execute function public.add_tow_company_owner_membership();

insert into public.tow_company_members (company_id, user_id, role, active)
select id, id, 'owner', true
from public.towing_company_profiles
on conflict (company_id, user_id) do nothing;

drop policy "jobs: towing_company reads open tow pool" on public.jobs;

create policy "jobs: towing_company reads open tow pool"
  on public.jobs for select
  to authenticated
  using (
    status::text = 'requested'
    and towing_company_id is null
    and request_type::text = 'tow_only'
    and released_to_towing_companies = true
    and public.current_role()::text = 'towing_company'
    and public.is_tow_company_owner(auth.uid())
  );

alter table public.tow_company_members enable row level security;
alter table public.tow_trucks enable row level security;

revoke all on public.tow_company_members from anon, authenticated;
grant select on public.tow_company_members to authenticated;
revoke all on public.tow_trucks from anon, authenticated;
grant select, insert, update, delete on public.tow_trucks to authenticated;

create policy "tow_company_members: members read their company"
  on public.tow_company_members for select
  to authenticated
  using (public.is_tow_member(company_id));

create policy "tow_trucks: members read company trucks"
  on public.tow_trucks for select
  to authenticated
  using (public.is_tow_member(company_id));

create policy "tow_trucks: owners insert company trucks"
  on public.tow_trucks for insert
  to authenticated
  with check (public.is_tow_company_owner(company_id));

create policy "tow_trucks: owners update company trucks"
  on public.tow_trucks for update
  to authenticated
  using (public.is_tow_company_owner(company_id))
  with check (public.is_tow_company_owner(company_id));

create policy "tow_trucks: owners delete company trucks"
  on public.tow_trucks for delete
  to authenticated
  using (public.is_tow_company_owner(company_id));

create policy "jobs: assigned towing driver reads job"
  on public.jobs for select
  to authenticated
  using (
    tow_driver_id = auth.uid()
    and public.is_tow_member(towing_company_id)
  );
