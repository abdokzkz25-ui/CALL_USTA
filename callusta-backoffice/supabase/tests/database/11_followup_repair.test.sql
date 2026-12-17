-- 0034: after a tow, the assigned mechanic can continue with the repair.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}');
insert into public.mechanic_profiles (id, shop_address, offers_towing)
  values ('cccccccc-0000-0000-0000-000000000003', 'Shop', true)
  on conflict (id) do update set shop_address = 'Shop', offers_towing = true;
insert into public.jobs (id, driver_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'requested', 'tow_and_repair');

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.claim_job('aaaaaaaa-1111-0000-0000-000000000001', 'tow_quote', null, null, null, '[{"key":"tow","amount":3500}]', 3500)$$, 'mechanic claims and prices the tow');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000001')$$, 'driver accepts the tow price');
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$update public.jobs set status = 'repairing' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'tow starts');
select lives_ok($$update public.jobs set status = 'completed' where id = 'aaaaaaaa-1111-0000-0000-000000000001'$$, 'tow delivered');
select lives_ok($$select public.create_followup_repair_job('aaaaaaaa-1111-0000-0000-000000000001')$$, 'follow-up repair created');
select results_eq(
  $$select mechanic_id, status::text, repair_location::text from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000001'$$,
  $$values ('cccccccc-0000-0000-0000-000000000003'::uuid, 'on_site_assessment', 'shop')$$,
  'repair waits at the shop with the same mechanic');
select is(public.create_followup_repair_job('aaaaaaaa-1111-0000-0000-000000000001'),
  (select id from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'calling it twice returns the same job');
select lives_ok($$select public.submit_quote((select id from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000001'), '[{"key":"labor","amount":8000}]', 8000)$$, 'mechanic prices the repair');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.accept_quote((select id from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000001'))$$, 'driver accepts the repair price');
select is((select status::text from public.jobs where related_job_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'accepted', 'repair can start');

select * from finish();
rollback;
