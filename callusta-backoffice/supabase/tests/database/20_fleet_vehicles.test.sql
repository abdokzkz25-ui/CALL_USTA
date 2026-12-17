-- 20261217190000 fleet_vehicles: confirm-claim trigger, approval import, isolation, suspended-account guards.
begin;
create extension if not exists pgtap with schema extensions;
select plan(69);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'ma@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000002', 'mb@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000003', 'mp@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000004', 'da@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000005', 'db@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000006', 'admin@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000007', 'sadmin@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000008', 'sdriver@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000009', 'mech@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000010', 'invitee@test.local', '{"role":"driver"}'),
  ('00000000-0000-0000-0000-000000000011', 'da2@test.local', '{"role":"driver"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000021', 'fl1@test.local', '{"fleet_application":"true"}', null),
  ('00000000-0000-0000-0000-000000000022', 'fl2@test.local', '{}', null),
  ('00000000-0000-0000-0000-000000000023', 'fl3@test.local', '{"fleet_application":"true"}', null),
  ('00000000-0000-0000-0000-000000000024', 'fl4@test.local', '{"fleet_application":"true"}', null),
  ('00000000-0000-0000-0000-000000000025', 'fl5@test.local', '{}', now()),
  ('00000000-0000-0000-0000-000000000026', 'fl6@test.local', '{}', now());
insert into public.fleets (id, name, status) values
  ('00000000-0000-0000-0000-0000000f0001', 'Fleet A', 'approved'), ('00000000-0000-0000-0000-0000000f0002', 'Fleet B', 'approved'), ('00000000-0000-0000-0000-0000000f0003', 'Fleet P', 'pending');
update public.profiles set fleet_id = '00000000-0000-0000-0000-0000000f0001', role = 'fleet_manager' where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set fleet_id = '00000000-0000-0000-0000-0000000f0002', role = 'fleet_manager' where id = '00000000-0000-0000-0000-000000000002';
update public.profiles set fleet_id = '00000000-0000-0000-0000-0000000f0003', role = 'fleet_manager' where id = '00000000-0000-0000-0000-000000000003';
update public.profiles set fleet_id = '00000000-0000-0000-0000-0000000f0001' where id in ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000011');
update public.profiles set fleet_id = '00000000-0000-0000-0000-0000000f0002' where id = '00000000-0000-0000-0000-000000000005';
update public.profiles set role = 'admin' where id in ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000007');
insert into public.fleet_drivers (fleet_id, driver_id) values ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-000000000004'), ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-000000000011'), ('00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-000000000005');
insert into public.fleet_depots (id, fleet_id, name, address, latitude, longitude) values
  ('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000f0001', 'Depot A', 'Addr A', 41, 29),
  ('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-0000000f0002', 'Depot B', 'Addr B', 40, 28);
insert into public.fleet_vehicles (id, fleet_id, depot_id, plate, truck_type) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000d0001', 'AA 100', 'tir'),
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000d0001', 'AA 200', 'tir'),
  ('00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000f0002', '00000000-0000-0000-0000-0000000d0002', 'BB 100', 'tir');

-- 1. anonymous submit, then email confirmation links it
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000001', 'Acme', 'fl1@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit fl1');
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000002', 'Acme', 'fl2@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit fl2');
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000003', 'Acme', 'fl3x@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit fl3 (other email)');
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000004', 'Acme', 'fl4@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit fl4');
reset role;
select is((select fleet_id from public.account_requests where phone='05320000001' and type='filo'), null, 'unconfirmed request not linked');
update auth.users set email_confirmed_at = now() where id in ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000023','00000000-0000-0000-0000-000000000024');
select ok((select fleet_id is not null and created_by = '00000000-0000-0000-0000-000000000021' from public.account_requests where phone='05320000001' and type='filo'), 'confirmed request gets fleet_id and created_by');
select ok((select role::text = 'fleet_manager' and role_chosen and fleet_id is not null from public.profiles where id = '00000000-0000-0000-0000-000000000021'), 'profile becomes fleet_manager');
select is((select status::text from public.fleets where id = (select fleet_id from public.account_requests where phone='05320000001' and type='filo')), 'pending', 'fleet is pending');
select is((select count(*)::int from public.fleet_vehicles where fleet_id = (select fleet_id from public.account_requests where phone='05320000001' and type='filo')), 0, 'no vehicles before approval');
-- 2. no flag / different email
select ok((select fleet_id is null and created_by is null from public.account_requests where phone='05320000002' and type='filo'), 'no metadata flag: not linked');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-000000000022'), 'driver', 'no flag: profile stays driver');
select ok((select fleet_id is null from public.account_requests where phone='05320000003' and type='filo'), 'flag but other email: not linked');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-000000000023'), 'driver', 'other email: profile stays driver');
-- 3. approval
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000002'), 'approved', 'ok')$$, 'UC001', null, 'approving unlinked raises UC001');
select is((select review_status from public.account_requests where phone='05320000002' and type='filo'), 'pending', 'unlinked stays pending');
select lives_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000001'), 'approved', 'ok')$$, 'approve linked');
select lives_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000004'), 'blocked', 'no')$$, 'block linked');
select throws_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000001'), 'approved', 'ok')$$, 'P0002', null, 'second approval raises P0002');
reset role;
select is((select count(*)::int from public.fleet_vehicles where fleet_id = (select fleet_id from public.account_requests where phone='05320000001' and type='filo')), 3, 'approval created exactly 3 vehicles');
select is((select count(*)::int from public.fleet_depots where fleet_id = (select fleet_id from public.account_requests where phone='05320000001' and type='filo')), 2, 'approval created exactly 2 depots');
select is((select status::text from public.fleets where id = (select fleet_id from public.account_requests where phone='05320000001' and type='filo')), 'approved', 'fleet approved');
select is((select count(*)::int from public.fleet_vehicles where fleet_id = (select fleet_id from public.account_requests where phone='05320000004' and type='filo')), 0, 'blocking creates no vehicles');
-- 4. signed-in resubmit
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000005', 'Acme', 'fl5@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit fl5');
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000006', 'Acme', 'other6@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'anon submit for other6');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000025","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000005', 'Acme', 'fl5@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, 'confirmed same-email applicant can resubmit');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000026","role":"authenticated"}';
select throws_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000006', 'Acme', 'fl6@test.local', 3, '[{"plate":"34 AA 001","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 002","truck_type":"tir","depot_name":"D1","depot_address":"Addr 1","depot_latitude":41,"depot_longitude":29},{"plate":"34 AA 003","truck_type":"van","depot_name":"D2","depot_address":"Addr 2","depot_latitude":40,"depot_longitude":28}]'::jsonb)$$, '23505', null, 'other-email user cannot take over request');
reset role;
select ok((select fleet_id is not null from public.account_requests where phone='05320000005' and type='filo'), 'resubmitted request linked via signed-in path');
-- 5. isolation
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.fleet_vehicles), 2, 'manager A sees only own vehicles');
select is((select count(*)::int from public.fleet_depots), 1, 'manager A sees only own depot');
select lives_ok($$update public.fleet_vehicles set truck_type='hacked' where id = '00000000-0000-0000-0000-0000000e0003'$$, 'update on B vehicle is silent no-op');
select lives_ok($$update public.fleet_depots set name='hacked' where fleet_id = '00000000-0000-0000-0000-0000000f0002'$$, 'update on B depot is silent no-op');
select lives_ok($$update public.fleet_vehicles set assigned_driver_id = '00000000-0000-0000-0000-000000000005' where id = '00000000-0000-0000-0000-0000000e0003'$$, 'assign on B vehicle is silent no-op');
select throws_ok($$update public.fleet_vehicles set fleet_id = '00000000-0000-0000-0000-0000000f0002' where id = '00000000-0000-0000-0000-0000000e0001'$$, '42501', null, 'cannot update fleet_id');
select throws_ok($$insert into public.fleet_vehicles (fleet_id, depot_id, plate, truck_type) values ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000d0001', 'X1', 't')$$, '42501', null, 'no direct insert');
select throws_ok($$delete from public.fleet_vehicles where id = '00000000-0000-0000-0000-0000000e0001'$$, '42501', null, 'no direct delete');
select throws_ok($$update public.fleet_vehicles set depot_id = '00000000-0000-0000-0000-0000000d0002' where id = '00000000-0000-0000-0000-0000000e0001'$$, '23503', null, 'cannot use other fleet depot');
select throws_ok($$update public.fleet_vehicles set assigned_driver_id = '00000000-0000-0000-0000-000000000005' where id = '00000000-0000-0000-0000-0000000e0001'$$, '23503', null, 'cannot assign driver outside roster');
reset role;
select is((select truck_type from public.fleet_vehicles where id = '00000000-0000-0000-0000-0000000e0003'), 'tir', 'B vehicle untouched');
select is((select name from public.fleet_depots where fleet_id = '00000000-0000-0000-0000-0000000f0002'), 'Depot B', 'B depot untouched');
select is((select assigned_driver_id from public.fleet_vehicles where id = '00000000-0000-0000-0000-0000000e0003'), null, 'B vehicle still unassigned');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.import_fleet_vehicles('[{"plate":"P1","truck_type":"t","depot_name":"x","depot_address":"y","depot_latitude":1,"depot_longitude":1}]'::jsonb)$$, '42501', null, 'pending fleet manager cannot import');
reset role;
-- 6. driver
update public.fleet_vehicles set assigned_driver_id = '00000000-0000-0000-0000-000000000004' where id = '00000000-0000-0000-0000-0000000e0001';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.fleet_vehicles), 1, 'driver sees only own vehicle');
select lives_ok($$update public.fleet_vehicles set plate='ZZ 9' where id = '00000000-0000-0000-0000-0000000e0001'$$, 'driver update is silent no-op');
reset role;
select is((select plate from public.fleet_vehicles where id = '00000000-0000-0000-0000-0000000e0001'), 'AA 100', 'driver could not change vehicle');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$update public.fleet_vehicles set assigned_driver_id = '00000000-0000-0000-0000-000000000004' where id = '00000000-0000-0000-0000-0000000e0002'$$, '23505', null, 'same driver on two vehicles');
select throws_ok($$update public.fleet_vehicles set archived_at = now() where id = '00000000-0000-0000-0000-0000000e0001'$$, '23514', null, 'archive while assigned raises');
select lives_ok($$update public.fleet_vehicles set archived_at = now(), assigned_driver_id = null where id = '00000000-0000-0000-0000-0000000e0001'$$, 'archive with unassign');
select lives_ok($$update public.fleet_vehicles set archived_at = null where id = '00000000-0000-0000-0000-0000000e0001'$$, 'restore');
reset role;
select ok((select archived_at is null and assigned_driver_id is null from public.fleet_vehicles where id = '00000000-0000-0000-0000-0000000e0001'), 'restored and unassigned');
-- 7. import
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.import_fleet_vehicles('[{"plate":"AB 1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1},{"plate":"ab1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1}]'::jsonb)$$, '23505', null, 'duplicate plate (spaces/case) raises');
reset role;
select is((select count(*)::int from public.fleet_vehicles where fleet_id = '00000000-0000-0000-0000-0000000f0001'), 2, 'nothing saved on failure');
select is((select count(*)::int from public.fleet_depots where name = 'Depot Z'), 0, 'depots rolled back too');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select is(public.import_fleet_vehicles('[{"plate":"OK 1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1}]'::jsonb), 1, 'valid import returns 1');
select throws_ok($$select public.add_fleet_vehicles('00000000-0000-0000-0000-0000000f0001', '[{"plate":"OK 1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1}]'::jsonb)$$, '42501', null, 'authenticated cannot call add_fleet_vehicles');
select throws_ok($$select public.import_request_vehicles((select id from public.account_requests where type='filo' and phone='05320000001'))$$, '42501', null, 'authenticated cannot call import_request_vehicles');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.import_fleet_vehicles('[{"plate":"OK 1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1}]'::jsonb)$$, '42501', null, 'driver cannot import');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select public.import_fleet_vehicles('[{"plate":"OK 1","truck_type":"t","depot_name":"Depot Z","depot_address":"Z","depot_latitude":1,"depot_longitude":1}]'::jsonb)$$, '42501', null, 'anon cannot import');
reset role;
-- 9. set_initial_role mechanic; 10. redeem invite
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000009","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.set_initial_role('mechanic')$$, 'choose mechanic');
reset role;
select is((select count(*)::int from public.mechanic_profiles where id = '00000000-0000-0000-0000-000000000009'), 1, 'mechanic_profiles row created');
insert into public.fleet_invites (fleet_id, created_by, token) values ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.redeem_fleet_invite('99999999-0000-0000-0000-000000000001')$$, 'redeem invite');
reset role;
select is((select count(*)::int from public.fleet_drivers where fleet_id = '00000000-0000-0000-0000-0000000f0001' and driver_id = '00000000-0000-0000-0000-000000000010'), 1, 'driver added to roster');
-- 8. suspended accounts fail closed
update public.profiles set account_status = 'suspended' where id in ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000008');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.admin_update_user('00000000-0000-0000-0000-000000000004', 'driver', 'active', 'x')$$, '42501', null, 'suspended admin: admin_update_user');
select throws_ok($$select public.admin_prepare_user_removal('00000000-0000-0000-0000-000000000004', 'x')$$, '42501', null, 'suspended admin: admin_prepare_user_removal');
select throws_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000002'), 'blocked', 'x')$$, '42501', null, 'suspended admin: admin_review_fleet_request');
select throws_ok($$select public.create_fleet_invite()$$, 'P0001', null, 'suspended admin: create_fleet_invite');
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000008","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.admin_update_user('00000000-0000-0000-0000-000000000004', 'driver', 'active', 'x')$$, '42501', null, 'suspended driver: admin_update_user');
select throws_ok($$select public.admin_prepare_user_removal('00000000-0000-0000-0000-000000000004', 'x')$$, '42501', null, 'suspended driver: admin_prepare_user_removal');
select throws_ok($$select public.admin_review_fleet_request((select id from public.account_requests where type='filo' and phone='05320000002'), 'blocked', 'x')$$, '42501', null, 'suspended driver: admin_review_fleet_request');
select throws_ok($$select public.create_fleet_invite()$$, 'P0001', null, 'suspended driver: create_fleet_invite');
reset role;
select * from finish();
rollback;
