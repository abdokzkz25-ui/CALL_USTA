-- 0030: provider profile rows, fleet_id trigger, atomic claim/quote RPCs, push triggers (no-op without Vault secrets).
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd@test.local',  '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'x@test.local',  '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local',  '{"role":"mechanic"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'fd@test.local', '{"role":"driver"}'),
  ('eeeeeeee-0000-0000-0000-000000000005', 't@test.local',  '{"role":"towing_company"}'),
  ('99999999-0000-0000-0000-000000000006', 'm2@test.local', '{"role":"mechanic"}'),
  ('88888888-0000-0000-0000-000000000007', 'y@test.local',  '{"role":"driver"}');

insert into public.fleets (id, name, status) values ('ffffffff-0000-0000-0000-00000000000f', 'Test Fleet', 'approved');
update public.profiles set fleet_id = 'ffffffff-0000-0000-0000-00000000000f' where id = 'dddddddd-0000-0000-0000-000000000004';

insert into public.mechanic_profiles (id, shop_address, offers_towing)
  values ('cccccccc-0000-0000-0000-000000000003', 'S', true)
  on conflict (id) do update set shop_address = 'S', offers_towing = true;
insert into public.mechanic_profiles (id) values ('99999999-0000-0000-0000-000000000006') on conflict (id) do nothing;
insert into public.towing_company_profiles (id) values ('eeeeeeee-0000-0000-0000-000000000005') on conflict (id) do nothing;

-- ===== set_initial_role creates the provider row =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.set_initial_role('mechanic');
set local request.jwt.claims = '{"sub":"88888888-0000-0000-0000-000000000007","role":"authenticated"}';
select public.set_initial_role('towing_company');
reset role;
select is((select count(*)::int from public.mechanic_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002'), 1, 'mechanic pick creates mechanic_profiles row');
select is((select count(*)::int from public.towing_company_profiles where id = '88888888-0000-0000-0000-000000000007'), 1, 'towing pick creates towing_company_profiles row');

-- ===== fleet_id is forced from the driver's profile =====
insert into public.jobs (id, driver_id, fleet_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-00000000000f', 'requested', 'repair');
select is((select fleet_id from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), null, 'forged fleet_id ignored for a non-fleet driver');
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select results_eq(
  $$update public.jobs set fleet_id = 'ffffffff-0000-0000-0000-00000000000f' where id = 'aaaaaaaa-1111-0000-0000-000000000001' returning fleet_id$$,
  $$values (null::uuid)$$,
  'driver cannot reassign an existing job to a fleet'
);
reset role;
select is((select fleet_id from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), null, 'update keeps fleet_id sourced from the driver profile');
insert into public.jobs (id, driver_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000004', 'requested', 'repair');
select is((select fleet_id from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000002'), 'ffffffff-0000-0000-0000-00000000000f'::uuid, 'fleet driver job gets the fleet id');

insert into public.jobs (id, driver_id, status, request_type, released_to_towing_companies) values
  ('aaaaaaaa-1111-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'requested', 'tow_and_repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'requested', 'tow_only', true);
insert into public.jobs (id, driver_id, mechanic_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'on_site_assessment', 'repair');

-- ===== claim_job =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000001', 'repair', 100, 200, 'c')$$, '42501', null, 'a driver cannot claim');
select throws_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000004', null)$$, '22023', null, 'null claim kind is rejected');

set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000001', 'repair', 100, 200, 'c')$$, 'mechanic claims a repair job');
select lives_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000002', 'repair', 100, 200, 'c')$$, 'mechanic claims a fleet job');
select lives_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000003', 'tow_quote', null, null, null, '[{"key":"tow","amount":50}]', 50)$$, 'mechanic claims + quotes a tow');

set local request.jwt.claims = '{"sub":"99999999-0000-0000-0000-000000000006","role":"authenticated"}';
select throws_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000001', 'repair', 100, 200, 'c')$$, 'P0001', 'lost_race', 'second mechanic loses the race');

set local request.jwt.claims = '{"sub":"eeeeeeee-0000-0000-0000-000000000005","role":"authenticated"}';
select throws_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000004', 'tow', null, null, null, '[{"key":"tow","amount":80}]', 80)$$,
  '42501', 'Tow assignments must use the authorized towing RPC.', 'legacy claim_job cannot bypass the towing assignment RPC');
reset role;

select is((select status::text || '/' || mechanic_id::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'range_proposed/cccccccc-0000-0000-0000-000000000003', 'solo claim -> range_proposed');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000002'), 'range_pending_fleet_approval', 'fleet claim -> pending fleet approval');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000003'), 'quoted', 'tow claim -> quoted');
select is((select count(*)::int from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000003' and status = 'pending'), 1, 'tow claim wrote its quote');
select is((select dropoff_address from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000003'), 'S', 'drop-off is the mechanic shop');
select is((select count(*)::int from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000004'), 0, 'blocked legacy tow claim does not create a quote');

-- ===== accept / decline =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000003')$$, '42501', null, 'only the job driver accepts');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000003')$$, 'driver accepts quote');
select throws_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000003')$$, 'P0001', 'lost_race', 'second accept loses');
select throws_ok($$select public.decline_quote('aaaaaaaa-1111-0000-0000-000000000004', 'too_expensive')$$,
  'P0001', 'lost_race', 'driver cannot decline a quote from the blocked legacy tow claim');
reset role;
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000003') || '/' || (select status::text from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000003'), 'accepted/accepted', 'job + quote accepted together');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000004') || '/' ||
  (select count(*)::text from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000004'),
  'requested/0', 'blocked legacy tow claim leaves job open without a quote');

-- ===== submit_quote: one quote per assessment =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.submit_quote('aaaaaaaa-1111-0000-0000-000000000005', '[{"key":"labor","amount":120}]', 120)$$, 'mechanic submits quote');
select throws_ok($$select public.submit_quote('aaaaaaaa-1111-0000-0000-000000000005', '[{"key":"labor","amount":999}]', 999)$$, 'P0001', 'lost_race', 'duplicate submit rejected');
reset role;
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000005') || '/' || (select count(*)::int from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000005'), 'quoted/1', 'job quoted with exactly one quote');
select is((select count(*)::int from public.mechanic_profiles where id = 'cccccccc-0000-0000-0000-000000000003'), 1, 'sanity: mechanic profile untouched');

select * from finish();
rollback;
