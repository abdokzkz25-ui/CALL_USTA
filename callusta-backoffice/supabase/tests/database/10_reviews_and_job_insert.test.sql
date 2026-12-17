-- 0033: jobs start empty, are never deleted by clients, and only the driver of
-- a completed job can review it, once.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}');
insert into public.mechanic_profiles (id) values ('cccccccc-0000-0000-0000-000000000003') on conflict (id) do nothing;
insert into public.jobs (id, driver_id, mechanic_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'repairing', 'repair'),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'completed', 'repair');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

-- ===== Creating jobs =====
select lives_ok($$insert into public.jobs (driver_id, request_type, description) values ('aaaaaaaa-0000-0000-0000-000000000001', 'repair', 'flat tire')$$, 'driver creates a normal request');
select throws_ok($$insert into public.jobs (driver_id, mechanic_id, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'completed')$$, '42501', null, 'driver cannot create an already completed job');
select throws_ok($$insert into public.jobs (driver_id, mechanic_id) values ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003')$$, '42501', null, 'driver cannot pre-assign a mechanic');
select throws_ok($$insert into public.jobs (driver_id, related_job_id) values ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000002')$$, '42501', null, 'driver cannot forge a follow-up job');
select is_empty($$delete from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000002' returning 1$$, 'driver cannot delete a finished job and its review');

-- ===== Reviews =====
select throws_ok($$insert into public.reviews (job_id, author_id, rating) values ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1)$$, '42501', null, 'no review before the job is completed');
select lives_ok($$insert into public.reviews (job_id, author_id, rating) values ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 4)$$, 'driver reviews a completed job');
select throws_ok($$insert into public.reviews (job_id, author_id, rating) values ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 1)$$, '23505', null, 'one review per job');

set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$insert into public.reviews (job_id, author_id, rating) values ('aaaaaaaa-1111-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 5)$$, '42501', null, 'mechanic cannot rate themselves');
select is((select rating_avg from public.mechanic_profiles where id = 'cccccccc-0000-0000-0000-000000000003'), 4.00::numeric, 'rating counts only the real review');
select is((select rating_count from public.mechanic_profiles where id = 'cccccccc-0000-0000-0000-000000000003'), 1, 'one review counted');

-- ===== A mechanic still sees the new open request, a finished job stays =====
select is((select count(*)::int from public.jobs where status = 'requested'), 1, 'new request is in the pool');
select is((select count(*)::int from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000002'), 1, 'finished job still exists');

select * from finish();
rollback;
