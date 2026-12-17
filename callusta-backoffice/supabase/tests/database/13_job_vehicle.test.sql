-- 20261217210000: the vehicle reaches the provider; the plate only once they have the job.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd1@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'd2@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm1@test.local', '{"role":"mechanic"}'),
  ('cccccccc-0000-0000-0000-000000000004', 'm2@test.local', '{"role":"mechanic"}'),
  ('dddddddd-0000-0000-0000-000000000005', 'mgr@test.local', '{"role":"driver"}'),
  ('dddddddd-0000-0000-0000-000000000006', 'mgr2@test.local', '{"role":"driver"}');
insert into public.mechanic_profiles (id) values
  ('cccccccc-0000-0000-0000-000000000003'), ('cccccccc-0000-0000-0000-000000000004') on conflict do nothing;
insert into public.fleets (id, name, status) values
  ('ffffffff-0000-0000-0000-00000000000f', 'Fleet A', 'approved'),
  ('ffffffff-0000-0000-0000-0000000000aa', 'Fleet B', 'approved');
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-00000000000f', role = 'fleet_manager' where id = 'dddddddd-0000-0000-0000-000000000005';
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-0000000000aa', role = 'fleet_manager' where id = 'dddddddd-0000-0000-0000-000000000006';

set local role authenticated;

-- ===== The driver saves a vehicle and asks for help =====
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$insert into public.vehicles (id, driver_id, type, make, model, year, plate)
  values ('11111111-0000-0000-0000-000000000001', auth.uid(), 'tractor', 'Volvo', 'FH 500', 2018, '41 ABC 105')$$, 'driver saves their vehicle');
select throws_ok($$insert into public.vehicles (driver_id, type) values (auth.uid(), 'spaceship')$$, '23514', null, 'unknown type is refused');
select throws_ok($$insert into public.vehicles (driver_id, make) values ('bbbbbbbb-0000-0000-0000-000000000002', 'X')$$, '42501', null, 'not for another driver');
select lives_ok($$insert into public.jobs (id, driver_id, vehicle) values
  ('22222222-0000-0000-0000-000000000001', auth.uid(), '{"make":"Fake"}')$$, 'driver asks for help');
select is((select vehicle from public.jobs), '{"type":"tractor","make":"Volvo","model":"FH 500","year":2018}'::jsonb, 'the database fills in the vehicle, not the client');
select is((select vehicle ? 'plate' from public.jobs), false, 'the plate is not on the job');
select throws_ok($$update public.jobs set vehicle = '{"make":"Fake"}'$$, 'P0001', null, 'the vehicle on a job cannot be changed');

set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$insert into public.jobs (id, driver_id) values ('22222222-0000-0000-0000-000000000002', auth.uid())$$, 'a driver without a vehicle can still ask');
select is((select vehicle from public.jobs where id = '22222222-0000-0000-0000-000000000002'), null, 'then the job has no vehicle');

-- ===== Plate: hidden before the claim, visible while working =====
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 0, 'an usta cannot list plates');
reset role;
update public.jobs set mechanic_id = 'cccccccc-0000-0000-0000-000000000003', status = 'repairing' where id = '22222222-0000-0000-0000-000000000001';
set local role authenticated;
select is((select plate from public.vehicles), '41 ABC 105', 'the usta on the job sees the plate');
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 0, 'another usta does not');
reset role;
update public.jobs set status = 'completed' where id = '22222222-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 0, 'nor does the usta after the job is done');

-- ===== Fleet manager =====
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000005","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 0, 'a manager cannot see an outside driver');
reset role;
set local request.jwt.claims = '';
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-00000000000f' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.fleet_drivers (fleet_id, driver_id) values ('ffffffff-0000-0000-0000-00000000000f', 'aaaaaaaa-0000-0000-0000-000000000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000005","role":"authenticated"}';
select is((select plate from public.vehicles), '41 ABC 105', 'the manager sees plates of their own drivers');
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000006","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 0, 'another fleet does not');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.vehicles), 1, 'the driver still reads their own');

select * from finish();
rollback;
