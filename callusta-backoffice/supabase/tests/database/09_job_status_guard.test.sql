-- 0032: each role can only make its own legal moves on a job.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}'),
  ('eeeeeeee-0000-0000-0000-000000000005', 't@test.local', '{"role":"towing_company"}');
insert into public.towing_company_profiles (id) values ('eeeeeeee-0000-0000-0000-000000000005') on conflict (id) do nothing;

insert into public.jobs (id, driver_id, mechanic_id, towing_company_id, status, request_type, released_to_towing_companies) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', null, null, 'requested', 'repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', null, 'quoted', 'repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', null, 'range_proposed', 'repair', false),
  ('aaaaaaaa-1111-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', null, 'eeeeeeee-0000-0000-0000-000000000005', 'accepted', 'tow_only', true),
  ('aaaaaaaa-1111-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', null, 'completed', 'repair', false);
insert into public.quotes (job_id, mechanic_id, total) values
  ('aaaaaaaa-1111-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 6750);

set local role authenticated;

-- ===== Driver: attacks =====
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$update public.jobs set status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'driver cannot complete a job');
select throws_ok($$update public.jobs set mechanic_id = 'cccccccc-0000-0000-0000-000000000003' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'driver cannot assign a mechanic');
select throws_ok($$update public.jobs set price_range_max = 1 where id = 'aaaaaaaa-1111-0000-0000-000000000003'$$, 'P0001', null, 'driver cannot edit the mechanic price range');
select throws_ok($$update public.jobs set status = 'accepted' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'P0001', null, 'driver accepts only through accept_quote');
select throws_ok($$update public.jobs set status = 'cancelled', cancelled_by = 'mechanic' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'P0001', null, 'driver cannot blame the mechanic for a cancellation');
select throws_ok($$update public.jobs set status = 'cancelled', cancelled_by = 'driver' where id = 'aaaaaaaa-1111-0000-0000-000000000005'$$, 'P0001', null, 'a completed job cannot be cancelled');
select throws_ok($$update public.jobs set cancelled_by = 'mechanic' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'P0001', null, 'cancel fields only change when cancelling');

-- ===== Mechanic: attacks =====
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$update public.jobs set status = 'repairing' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'P0001', null, 'mechanic cannot start before the price is accepted');
select throws_ok($$update public.jobs set status = 'accepted' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'P0001', null, 'mechanic cannot accept their own price');
select throws_ok($$update public.jobs set status = 'range_accepted' where id = 'aaaaaaaa-1111-0000-0000-000000000003'$$, 'P0001', null, 'mechanic cannot accept their own range');
select is_empty($$update public.jobs set mechanic_id = 'cccccccc-0000-0000-0000-000000000003', status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000001' returning 1$$, 'mechanic claims only through claim_job');

-- ===== The normal flow still works =====
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$update public.jobs set photos = array['x/photo.jpg'] where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'driver attaches a photo');
select lives_ok($$update public.jobs set status = 'range_accepted', range_accepted_at = now() where id = 'aaaaaaaa-1111-0000-0000-000000000003'$$, 'driver accepts the range');
select lives_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000002')$$, 'driver accepts the price');
select lives_ok($$update public.jobs set status = 'cancelled', cancel_reason = 'other', cancelled_by = 'driver' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'driver cancels an open request');

set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$update public.jobs set status = 'mechanic_en_route' where id = 'aaaaaaaa-1111-0000-0000-000000000003'$$, 'mechanic sets off');
select lives_ok($$update public.jobs set status = 'on_site_assessment', repair_location = 'mobile', tow_partner = null, tow_fee = null where id = 'aaaaaaaa-1111-0000-0000-000000000003'$$, 'mechanic assesses on site');
select lives_ok($$update public.jobs set status = 'repairing' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'mechanic starts once accepted');
select lives_ok($$update public.jobs set status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000002'$$, 'mechanic completes');

set local request.jwt.claims = '{"sub":"eeeeeeee-0000-0000-0000-000000000005","role":"authenticated"}';
select throws_ok($$update public.jobs set status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000004'$$, 'P0001', null, 'towing company cannot skip transport');
select lives_ok($$update public.jobs set status = 'repairing' where id = 'aaaaaaaa-1111-0000-0000-000000000004'$$, 'towing company starts transport');
select lives_ok($$update public.jobs set status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000004'$$, 'towing company delivers');

select * from finish();
rollback;
