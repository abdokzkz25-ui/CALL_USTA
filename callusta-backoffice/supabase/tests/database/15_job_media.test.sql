-- 20261217220000: the breakdown photo follows the job.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd1@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'd2@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm1@test.local', '{"role":"mechanic"}'),
  ('cccccccc-0000-0000-0000-000000000004', 'm2@test.local', '{"role":"mechanic"}');
insert into public.jobs (id, driver_id) values ('22222222-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$insert into storage.objects (id, bucket_id, name) values (gen_random_uuid(), 'job-media', '22222222-0000-0000-0000-000000000001/photo.jpg')$$, '42501', null, 'another driver cannot add a photo');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$insert into storage.objects (id, bucket_id, name) values (gen_random_uuid(), 'job-media', '22222222-0000-0000-0000-000000000001/photo.jpg')$$, 'the driver adds a photo');
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 1, 'the driver sees it');
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 0, 'another driver does not');
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 1, 'an usta sees it before giving a price');
select lives_ok($$select public.claim_job('22222222-0000-0000-0000-000000000001', 'repair', 100, 200, 'x')$$, 'and takes the job');
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 1, 'and still sees it');
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 0, 'other ustas no longer do');
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from storage.objects where bucket_id = 'job-media'), 0, 'nor does anyone signed out');

select * from finish();
rollback;
