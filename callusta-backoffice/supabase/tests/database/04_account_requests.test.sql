-- account_requests (0027): public submit via RPC only, staff-only read.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'staff@test.local', '{"role":"driver"}');
update public.profiles set role = 'support_agent' where id = 'cccccccc-0000-0000-0000-000000000003';

-- ===== Anonymous visitor =====
set local role anon;
select lives_ok($$select public.submit_account_request('filo', 'Ali Veli', '05321234567', 'Acme Lojistik', '40')$$, 'anon can submit');
select lives_ok($$select public.submit_account_request('filo', 'Ali V.', '05321234567', 'Acme', '41')$$, 'same type+phone upserts');
select throws_ok($$select public.submit_account_request('admin', 'X', '05321234567', '', '')$$, '23514', null, 'invalid type rejected');
select throws_ok($$select public.submit_account_request('usta', 'X', '123', '', '')$$, '23514', null, 'invalid phone rejected');
select throws_ok($$insert into public.account_requests (type, name, phone) values ('usta', 'X', '05321234568')$$, '42501', null, 'anon cannot insert directly');

-- ===== Read access =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.account_requests), 0, 'driver sees no requests');
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.account_requests), 1, 'staff sees deduped request');

select is((select name from public.account_requests), 'Ali Veli', 'repeat submit keeps the first entry');
select ok((select consented_at is not null from public.account_requests), 'consented_at set');

select * from finish();
rollback;
