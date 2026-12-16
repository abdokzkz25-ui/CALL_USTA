-- RLS: cross-user isolation on jobs, quotes, chat_messages.
-- (push_tokens does not exist in migrations 0001-0026; "messages" is public.chat_messages.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixtures as postgres (auth.uid() null, so the jobs insert gate is skipped).
-- handle_new_user() creates profiles from raw_user_meta_data->>'role'.
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}');

insert into public.jobs (id, driver_id, mechanic_id, status, description) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', null, 'requested', 'A job'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 'quoted', 'B job');

insert into public.quotes (id, job_id, mechanic_id, total) values
  ('bbbbbbbb-2222-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 100);

insert into public.chat_messages (id, job_id, sender_id, text) values
  ('bbbbbbbb-3333-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'hello from B');

-- ===== Act as user A =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 1, 'A sees own job');
select is((select count(*)::int from public.jobs where id = 'bbbbbbbb-1111-0000-0000-000000000002'), 0, 'A cannot select B job');
select is((select count(*)::int from public.quotes where id = 'bbbbbbbb-2222-0000-0000-000000000002'), 0, 'A cannot select B quote');
select is((select count(*)::int from public.chat_messages where id = 'bbbbbbbb-3333-0000-0000-000000000002'), 0, 'A cannot select B message');

select lives_ok($$update public.jobs set description = 'hacked' where id = 'bbbbbbbb-1111-0000-0000-000000000002'$$, 'A update of B job is a silent no-op');
select lives_ok($$update public.quotes set total = 1 where id = 'bbbbbbbb-2222-0000-0000-000000000002'$$, 'A update of B quote is a silent no-op');
select lives_ok($$update public.chat_messages set text = 'hacked' where id = 'bbbbbbbb-3333-0000-0000-000000000002'$$, 'A update of B message is a silent no-op');
select lives_ok($$delete from public.jobs where id = 'bbbbbbbb-1111-0000-0000-000000000002'$$, 'A delete of B job is a silent no-op');
select lives_ok($$delete from public.quotes where id = 'bbbbbbbb-2222-0000-0000-000000000002'$$, 'A delete of B quote is a silent no-op');
select lives_ok($$delete from public.chat_messages where id = 'bbbbbbbb-3333-0000-0000-000000000002'$$, 'A delete of B message is a silent no-op');

select throws_ok(
  $$insert into public.jobs (driver_id) values ('bbbbbbbb-0000-0000-0000-000000000002')$$,
  '42501', null, 'A cannot insert a job as B');
select throws_ok(
  $$insert into public.quotes (job_id, mechanic_id, total) values ('bbbbbbbb-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 1)$$,
  '42501', null, 'A cannot insert a quote on B job');
select throws_ok(
  $$insert into public.chat_messages (job_id, sender_id, text) values ('bbbbbbbb-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'x')$$,
  '42501', null, 'A cannot post a message on B job');

-- ===== Act as user B: nothing of B changed =====
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

select is((select description from public.jobs where id = 'bbbbbbbb-1111-0000-0000-000000000002'), 'B job', 'B job intact (not updated or deleted by A)');
select is((select total from public.quotes where id = 'bbbbbbbb-2222-0000-0000-000000000002'), 100::numeric, 'B quote intact');
select is((select text from public.chat_messages where id = 'bbbbbbbb-3333-0000-0000-000000000002'), 'hello from B', 'B message intact');
select is((select count(*)::int from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 0, 'B cannot select A job');

select * from finish();
rollback;
