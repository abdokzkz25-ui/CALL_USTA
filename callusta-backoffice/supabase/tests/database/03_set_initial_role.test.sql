-- set_initial_role (0025) + profiles self-escalation guard (0003/0023/0025).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"driver"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'anon@test.local', '{"role":"driver"}');

-- ===== Anonymous JWT =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated","is_anonymous":true}';
select throws_ok($$select public.set_initial_role('driver')$$, '42501', 'Must be signed in to choose a role.', 'anonymous JWT cannot set a role');

-- ===== User B: disallowed roles, then self-escalation =====
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.set_initial_role('admin')$$, 'P0001', 'Role must be driver, mechanic or towing_company.', 'role admin rejected');
select throws_ok($$select public.set_initial_role('fleet_manager')$$, 'P0001', 'Role must be driver, mechanic or towing_company.', 'role fleet_manager rejected');
select throws_ok($$update public.profiles set role = 'admin' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, 'P0001', 'Cannot change your own role.', 'direct role update blocked');
select throws_ok($$update public.profiles set role_chosen = true where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, 'P0001', 'Cannot change role_chosen directly.', 'direct role_chosen update blocked');

-- ===== User A: works once, fails the second time =====
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select role::text from public.set_initial_role('mechanic')), 'mechanic', 'first set_initial_role succeeds');
select is((select role_chosen from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), true, 'role_chosen is now true');
select throws_ok($$select public.set_initial_role('driver')$$, 'P0001', 'Role has already been chosen.', 'second set_initial_role fails');
select throws_ok($$update public.profiles set role_chosen = false where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'P0001', 'Cannot change role_chosen directly.', 'cannot reset role_chosen to re-pick');
select throws_ok($$update public.profiles set role = 'driver' where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'P0001', 'Cannot change your own role.', 'direct role update blocked after pick');

select * from finish();
rollback;
