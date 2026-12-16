-- push_tokens (0029): users see and manage only their own tokens.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"driver"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$insert into public.push_tokens (user_id, token, platform) values ('aaaaaaaa-0000-0000-0000-000000000001', 'ExponentPushToken[a]', 'android')$$, 'user inserts own token');
select throws_ok($$insert into public.push_tokens (user_id, token, platform) values ('bbbbbbbb-0000-0000-0000-000000000002', 'ExponentPushToken[x]', 'ios')$$, '42501', null, 'cannot insert a token for another user');

set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'user B cannot see user A token');
select is_empty($$update public.push_tokens set platform = 'ios' returning 1$$, 'user B cannot update user A token');
select is_empty($$delete from public.push_tokens returning 1$$, 'user B cannot delete user A token');

set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 1, 'user A still sees own token');
select results_eq($$delete from public.push_tokens returning 1$$, $$values (1)$$, 'user A deletes own token');

-- ===== register_push_token: the last user to sign in on a device owns its token =====
select lives_ok($$select public.register_push_token('ExponentPushToken[shared]', 'android')$$, 'A registers a token via rpc');
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.register_push_token('ExponentPushToken[shared]', 'ios')$$, 'B re-registers the same device token');
select is((select count(*)::int from public.push_tokens), 1, 'B now owns the token');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'A no longer owns it');
select throws_ok($$select public.register_push_token('garbage', 'ios')$$, '23514', null, 'malformed token rejected');

select * from finish();
rollback;
