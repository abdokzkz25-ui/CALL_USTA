-- 0035: fleet-wide data is for the fleet manager, not for every fleet driver.
-- 0036: redeeming an invite adds the driver to the roster.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd1@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'd2@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'mgr@test.local', '{"role":"driver"}');
insert into public.fleets (id, name, status) values ('ffffffff-0000-0000-0000-00000000000f', 'Test Fleet', 'approved');
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-00000000000f'
  where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000004');
update public.profiles set role = 'fleet_manager' where id = 'dddddddd-0000-0000-0000-000000000004';
insert into public.fleet_drivers (fleet_id, driver_id) values ('ffffffff-0000-0000-0000-00000000000f', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.jobs (id, driver_id, mechanic_id, status) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'fleet_approval_pending');
insert into public.quotes (job_id, mechanic_id, total) values ('aaaaaaaa-1111-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 500);
insert into public.fleet_invoices (fleet_id, amount) values ('ffffffff-0000-0000-0000-00000000000f', 500);
insert into public.fleet_invites (token, fleet_id, created_by) values
  ('11111111-2222-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'dddddddd-0000-0000-0000-000000000004'),
  ('11111111-2222-0000-0000-000000000002', 'ffffffff-0000-0000-0000-00000000000f', 'dddddddd-0000-0000-0000-000000000004');

set local role authenticated;

-- ===== Joining =====
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.redeem_fleet_invite('11111111-2222-0000-0000-000000000001')$$, 'P0001', null, 'a mechanic cannot join as a fleet driver');
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.redeem_fleet_invite('11111111-2222-0000-0000-000000000001')$$, 'driver 2 joins with the link');
select is((select fleet_id from public.profiles where id = auth.uid()), 'ffffffff-0000-0000-0000-00000000000f'::uuid, 'driver 2 is linked to the fleet');
select is((select employment_type::text from public.profiles where id = auth.uid()), 'company-driver', 'driver 2 is a company driver');
select throws_ok($$select public.redeem_fleet_invite('11111111-2222-0000-0000-000000000002')$$, 'P0001', null, 'already in a fleet');

-- ===== A fleet driver sees only their own data =====
select is((select count(*)::int from public.jobs), 0, 'driver 2 cannot read driver 1 job');
select is((select count(*)::int from public.quotes), 0, 'driver 2 cannot read driver 1 quote');
select is((select count(*)::int from public.fleet_invoices), 0, 'driver 2 cannot read fleet invoices');
select is((select count(*)::int from public.fleet_invites), 0, 'driver 2 cannot read invite tokens');
select is((select count(*)::int from public.fleet_drivers), 1, 'driver 2 sees only their own membership');
select is((select name from public.fleets), 'Test Fleet', 'driver 2 can read the name of their fleet');

-- ===== Driver 1 still has their own job =====
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.jobs), 1, 'driver 1 reads own job');
select is((select count(*)::int from public.quotes), 1, 'driver 1 reads own quote');

-- ===== The manager sees everything =====
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.jobs), 1, 'manager reads fleet jobs');
select is((select count(*)::int from public.quotes), 1, 'manager reads fleet quotes');
select is((select count(*)::int from public.fleet_invoices), 1, 'manager reads fleet invoices');
select is((select count(*)::int from public.fleet_invites), 2, 'manager reads invites');
select is((select count(*)::int from public.fleet_drivers), 2, 'new driver is on the roster');
select lives_ok($$select public.rpc_fleet_decide_job('aaaaaaaa-1111-0000-0000-000000000001', 'approve', null)$$, 'manager can still approve');

select * from finish();
rollback;
