-- 0028: fleet approval policy needs the fleet_manager role, the guard limits
-- writable columns, rpc_fleet_decide_job is atomic (quote accept + tow).
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd1@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'd2@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'mech@test.local', '{"role":"mechanic"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'mgr@test.local', '{"role":"driver"}');

insert into public.fleets (id, name, status) values ('ffffffff-0000-0000-0000-00000000000f', 'Test Fleet', 'approved');
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-00000000000f'
  where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000004');
update public.profiles set role = 'fleet_manager' where id = 'dddddddd-0000-0000-0000-000000000004';

insert into public.mechanic_profiles (id, shop_address, shop_lat, shop_lng)
  values ('cccccccc-0000-0000-0000-000000000003', 'Test Shop', 41.0, 29.0)
  on conflict (id) do update set shop_address = 'Test Shop', shop_lat = 41.0, shop_lng = 29.0;

insert into public.jobs (id, driver_id, fleet_id, mechanic_id, status, description, request_type, released_to_towing_companies) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'cccccccc-0000-0000-0000-000000000003', 'range_pending_fleet_approval', 'J1', 'repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'cccccccc-0000-0000-0000-000000000003', 'fleet_approval_pending', 'J2', 'repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'cccccccc-0000-0000-0000-000000000003', 'range_pending_fleet_approval', 'J3', 'tow_and_repair', true),
  ('aaaaaaaa-1111-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'cccccccc-0000-0000-0000-000000000003', 'fleet_approval_pending', 'J4', 'repair', false);

insert into public.quotes (id, job_id, mechanic_id, total) values
  ('aaaaaaaa-2222-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 100);

-- ===== Another fleet driver (not the job's driver) =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$update public.jobs set description = 'hacked' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'fleet driver update is a silent no-op');
reset role;
select is((select description from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'J1', 'pending job untouched by fleet driver');

-- ===== The job's own driver cannot self-approve =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$update public.jobs set status = 'range_accepted' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'driver cannot self-approve');
select throws_ok($$select public.rpc_fleet_decide_job('aaaaaaaa-1111-0000-0000-000000000001', 'approve', null)$$, '42501', null, 'driver cannot call decide rpc');

-- ===== Fleet manager =====
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$update public.jobs set price_range_min = 1 where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'manager cannot change price');
select throws_ok($$update public.jobs set mechanic_id = null where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'manager cannot change mechanic');
select throws_ok($$update public.jobs set status = 'accepted' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'manager cannot skip range approval state');
select throws_ok($$update public.jobs set range_decided_at = now() where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'manager cannot edit audit columns without a decision');
select lives_ok($$update public.jobs set status = 'range_accepted', range_approved_by = auth.uid(), range_decided_at = now() where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'manager can approve');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'range_accepted', 'J1 approved');

-- quote approval accepts the pending quote
select is(public.rpc_fleet_decide_job('aaaaaaaa-1111-0000-0000-000000000002', 'approve', null), true, 'rpc approves quote gate');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000002'), 'accepted', 'J2 accepted');
select is((select status::text from public.quotes where id = 'aaaaaaaa-2222-0000-0000-000000000002'), 'accepted', 'quote accepted in same call');

-- remote-estimate range approval creates the tow atomically
select is(public.rpc_fleet_decide_job('aaaaaaaa-1111-0000-0000-000000000003', 'approve', null), true, 'rpc approves range gate');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000003'), 'awaiting_tow_for_repair', 'J3 parked for tow');
select is((select count(*)::int from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000003' and request_type = 'tow_only'), 1, 'tow job created');

-- decline
select is(public.rpc_fleet_decide_job('aaaaaaaa-1111-0000-0000-000000000004', 'decline', 'too pricey'), true, 'rpc declines');
select is((select status::text || ':' || fleet_decision_reason from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000004'), 'cancelled:too pricey', 'J4 cancelled with reason');

select * from finish();
rollback;
