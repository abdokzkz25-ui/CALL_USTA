-- 20261217211000: the AI summary and safety flags are stored with the request.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd1@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm1@test.local', '{"role":"mechanic"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$insert into public.jobs (id, driver_id, description_tr, safety_flags) values
  ('22222222-0000-0000-0000-000000000001', auth.uid(), 'Lastik patlamış.', '{injury}')$$, 'driver sends the AI summary');
select throws_ok($$insert into public.jobs (driver_id, safety_flags) values (auth.uid(), '{made_up}')$$, '23514', null, 'unknown flags are refused');
select throws_ok($$update public.jobs set safety_flags = '{}'$$, 'P0001', null, 'a warning cannot be removed later');

set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select description_tr from public.jobs), 'Lastik patlamış.', 'an usta reads the Turkish summary before claiming');
select is((select safety_flags from public.jobs), '{injury}'::text[], 'and the warning');

select * from finish();
rollback;
