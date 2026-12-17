-- 20261217234500: destination import/edit, and positions are not client-writable.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'ma@test.local', '{}'),
  ('00000000-0000-0000-0000-000000000002', 'mb@test.local', '{}');
insert into public.fleets (id, name, status) values
  ('00000000-0000-0000-0000-0000000f0001', 'Fleet A', 'approved'), ('00000000-0000-0000-0000-0000000f0002', 'Fleet B', 'approved');
update public.profiles set role = 'fleet_manager', fleet_id = '00000000-0000-0000-0000-0000000f0001' where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set role = 'fleet_manager', fleet_id = '00000000-0000-0000-0000-0000000f0002' where id = '00000000-0000-0000-0000-000000000002';

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select lives_ok($$select public.submit_fleet_account_request('Ali Veli', '05320000001', 'Acme', 'a@test.local', 1, '[{"plate":"P1","truck_type":"t","depot_name":"D","depot_address":"A","depot_latitude":41,"depot_longitude":29,"destination":"Bursa"}]'::jsonb)$$, 'application with destination');
reset role;
select is((select destination from public.account_request_trucks where plate = 'P1'), 'Bursa', 'application keeps destination');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select is(public.import_fleet_vehicles('[{"plate":"P1","truck_type":"t","depot_name":"D","depot_address":"A","depot_latitude":41,"depot_longitude":29,"destination":"Ankara"},{"plate":"P2","truck_type":"t","depot_name":"D","depot_address":"A","depot_latitude":41,"depot_longitude":29}]'::jsonb), 2, 'import with and without destination');
select is((select array_agg(destination order by plate) from public.fleet_vehicles), array['Ankara', null], 'destination saved, optional');
select lives_ok($$update public.fleet_vehicles set destination = 'Izmir' where plate = 'P2'$$, 'manager edits destination');
select throws_ok($$update public.fleet_vehicles set last_lat = 41 where plate = 'P2'$$, '42501', null, 'manager cannot write a position');
reset role;
select throws_ok($$update public.fleet_vehicles set last_lat = 41 where plate = 'P2'$$, '23514', null, 'partial position rejected');
select lives_ok($$update public.fleet_vehicles set last_lat = 41, last_lng = 29, last_motion = 'moving', last_seen_at = now() where plate = 'P2'$$, 'full position accepted');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.fleet_vehicles where last_lat is not null), 0, 'other fleet sees no positions');
reset role;
select * from finish();
rollback;
