-- RLS + grants for the 0025/0026 agents platform tables and RPCs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"role":"driver"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"role":"driver"}');

insert into public.agent_runs (user_id, agent, input_kind, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'intake', 'text', 'ok'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'intake', 'text', 'ok');
insert into public.ai_quota (user_id, day, intakes) values
  ('aaaaaaaa-0000-0000-0000-000000000001', current_date, 1),
  ('bbbbbbbb-0000-0000-0000-000000000002', current_date, 1);
insert into public.rate_limits (key, window_start, count) values ('k', now(), 1);
insert into public.domain_events (type) values ('t');

-- ===== Function privileges (catalog level) =====
select is(has_function_privilege('authenticated', 'public.rpc_consume_ai_quota(uuid,text,numeric)', 'execute'), false, 'authenticated cannot execute rpc_consume_ai_quota');
select is(has_function_privilege('service_role', 'public.rpc_consume_ai_quota(uuid,text,numeric)', 'execute'), true, 'service_role can execute rpc_consume_ai_quota');
select is(has_function_privilege('authenticated', 'public.rpc_rate_limit_hit(uuid,text,integer,integer)', 'execute'), false, 'authenticated cannot execute rpc_rate_limit_hit');
select is(has_function_privilege('service_role', 'public.rpc_rate_limit_hit(uuid,text,integer,integer)', 'execute'), true, 'service_role can execute rpc_rate_limit_hit');
select is(has_function_privilege('authenticated', 'public.rpc_spent_today_usd()', 'execute'), false, 'authenticated cannot execute rpc_spent_today_usd');
select is(has_function_privilege('service_role', 'public.rpc_spent_today_usd()', 'execute'), true, 'service_role can execute rpc_spent_today_usd');

-- ===== service_role actually works =====
set local role service_role;
select is(public.rpc_consume_ai_quota('aaaaaaaa-0000-0000-0000-000000000001', 'intake', 0.01), true, 'service_role consumes quota');
select is(public.rpc_rate_limit_hit('aaaaaaaa-0000-0000-0000-000000000001', 'x', 60, 5), true, 'service_role rate limit hit');
select is(public.rpc_spent_today_usd(), 0::numeric, 'service_role reads spend');
reset role;

-- ===== Act as user A =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok($$select public.rpc_consume_ai_quota('aaaaaaaa-0000-0000-0000-000000000001', 'intake', 0)$$, '42501', null, 'authenticated call to rpc_consume_ai_quota denied');
select throws_ok($$select public.rpc_rate_limit_hit('aaaaaaaa-0000-0000-0000-000000000001', 'x', 60, 5)$$, '42501', null, 'authenticated call to rpc_rate_limit_hit denied');
select throws_ok($$select public.rpc_spent_today_usd()$$, '42501', null, 'authenticated call to rpc_spent_today_usd denied');

select results_eq($$select user_id from public.agent_runs$$, $$values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$, 'A sees only own agent_runs');
select throws_ok($$insert into public.agent_runs (user_id, agent, input_kind, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'intake', 'text', 'ok')$$, '42501', null, 'authenticated insert into agent_runs fails');
select results_eq($$select user_id from public.ai_quota$$, $$values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$, 'A sees only own ai_quota');
select throws_ok($$select count(*) from public.rate_limits$$, '42501', null, 'authenticated has no access to rate_limits');
select throws_ok($$select count(*) from public.domain_events$$, '42501', null, 'authenticated has no access to domain_events');

-- anon is also locked out of the server-only RPC
reset role;
set local role anon;
select throws_ok($$select public.rpc_spent_today_usd()$$, '42501', null, 'anon call to rpc_spent_today_usd denied');
reset role;

select is(has_table_privilege('authenticated', 'public.agent_runs', 'insert'), false, 'authenticated has no INSERT grant on agent_runs');

select * from finish();
rollback;
