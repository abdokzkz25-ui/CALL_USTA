begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'tow-owner-a@test.local', '{"role":"towing_company"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'tow-owner-b@test.local', '{"role":"towing_company"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'tow-driver-a@test.local', '{"role":"towing_company"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'tow-driver-b@test.local', '{"role":"towing_company"}'),
  ('99999999-0000-0000-0000-000000000005', 'tow-job-driver@test.local', '{"role":"driver"}');

update public.profiles
set role = 'towing_company', role_chosen = true
where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);

insert into public.towing_company_profiles (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002');

insert into public.tow_company_members (company_id, user_id, role, active) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'driver', true),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000004', 'driver', true);

insert into public.tow_trucks (id, company_id, plate, truck_type, capacity_kg) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'TOW-A-001', 'flatbed', 12000),
  ('eeeeeeee-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'TOW-B-001', 'heavy', 24000);

insert into public.jobs (id, driver_id, status, description, request_type, mobility, released_to_towing_companies) values
  ('ffffffff-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000005', 'requested', 'Tow isolation test', 'tow_only', 'immobile', true),
  ('ffffffff-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 'requested', 'Driver assignment guard test', 'tow_only', 'immobile', true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.jobs where id = 'ffffffff-0000-0000-0000-000000000001'),
  0, 'driver cannot read the open tow pool');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.is_tow_member('aaaaaaaa-0000-0000-0000-000000000001'), true, 'owner belongs to own company');
select is((select count(*)::int from public.tow_company_members), 2, 'owner reads only own company memberships');
select is((select count(*)::int from public.tow_trucks), 1, 'owner reads only own trucks');
select throws_ok($$insert into public.jobs (
  driver_id, status, description, request_type, mobility,
  released_to_towing_companies, towing_company_id
) values (
  'aaaaaaaa-0000-0000-0000-000000000001', 'requested', 'Direct assignment insert',
  'tow_only', 'immobile', true, 'aaaaaaaa-0000-0000-0000-000000000001'
)$$, '42501', 'Tow assignments must use the authorized towing RPC.', 'owner cannot set tow assignment on insert');
select throws_ok($$select public.rpc_claim_tow(
  'ffffffff-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000002'
)$$, '22023', 'Active company truck not found.', 'owner cannot claim with another company truck');
with changed as (
  update public.jobs
  set towing_company_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  where id = 'ffffffff-0000-0000-0000-000000000001'
  returning id
) select is((select count(*)::int from changed), 0, 'direct open-pool claim update is denied');
select is((select towing_company_id::text from public.rpc_claim_tow(
  'ffffffff-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000001'
)), 'aaaaaaaa-0000-0000-0000-000000000001', 'owner atomically claims with own active truck');
select is((select tow_truck_id::text from public.jobs where id = 'ffffffff-0000-0000-0000-000000000001'),
  'eeeeeeee-0000-0000-0000-000000000001', 'claim assigns the selected truck');
select is((select tow_driver_id::text from public.rpc_assign_tow_driver(
  'ffffffff-0000-0000-0000-000000000001',
  'cccccccc-0000-0000-0000-000000000003'
)), 'cccccccc-0000-0000-0000-000000000003', 'owner assigns an active company driver');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.is_tow_member('aaaaaaaa-0000-0000-0000-000000000001'), false, 'other company is not a member');
select is((select count(*)::int from public.tow_trucks), 1, 'second owner reads only own trucks');
select throws_ok($$select public.rpc_assign_tow_driver(
  'ffffffff-0000-0000-0000-000000000001',
  'dddddddd-0000-0000-0000-000000000004'
)$$, '42501', 'Job not found in your towing company.', 'other company cannot assign a driver');
select throws_ok($$select public.rpc_claim_tow(
  'ffffffff-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000002'
)$$, 'P0001', 'Tow is no longer available.', 'claimed tow cannot be claimed again');
with changed as (
  update public.tow_trucks
  set active = false
  where id = 'eeeeeeee-0000-0000-0000-000000000001'
  returning id
) select is((select count(*)::int from changed), 0, 'other company cannot update another company truck');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.is_tow_member('aaaaaaaa-0000-0000-0000-000000000001'), true, 'active company driver is a member');
select is((select count(*)::int from public.tow_trucks), 1, 'driver reads own company trucks');
select is((select count(*)::int from public.jobs where id = 'ffffffff-0000-0000-0000-000000000001'),
  1, 'assigned driver reads assigned job');
-- RLS now hides the row from a non-driver role, so the update matches nothing.
with changed as (
  update public.jobs
  set tow_driver_id = 'dddddddd-0000-0000-0000-000000000004'
  where id = 'ffffffff-0000-0000-0000-000000000002'
  returning id
) select is((select count(*)::int from changed), 0, 'driver cannot bypass assignment RPC');
select throws_ok($$select public.rpc_assign_tow_driver(
  'ffffffff-0000-0000-0000-000000000001',
  'dddddddd-0000-0000-0000-000000000004'
)$$, '42501', 'Only an active towing company owner can assign drivers.', 'driver cannot assign jobs');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.jobs where id = 'ffffffff-0000-0000-0000-000000000001'),
  0, 'another company driver cannot read the job');
reset role;

update public.tow_company_members
set active = false
where company_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  and user_id = 'cccccccc-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.jobs where id = 'ffffffff-0000-0000-0000-000000000001'),
  0, 'inactive driver cannot read assigned job');

select * from finish();
rollback;
