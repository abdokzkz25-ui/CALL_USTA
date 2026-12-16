-- 0031: a quote's price cannot be changed, or a quote added, by writing to the table.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'd@test.local', '{"role":"driver"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'm@test.local', '{"role":"mechanic"}');
insert into public.jobs (id, driver_id, mechanic_id, status, request_type) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'on_site_assessment', 'repair');

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.submit_quote('aaaaaaaa-1111-0000-0000-000000000001', '[{"key":"labor","amount":6750}]', 6750)$$, 'mechanic submits a quote through the rpc');
select is_empty($$update public.quotes set total = 99999 where job_id = 'aaaaaaaa-1111-0000-0000-000000000001' returning 1$$, 'mechanic cannot raise the price after sending it');
select throws_ok($$insert into public.quotes (job_id, mechanic_id, total) values ('aaaaaaaa-1111-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 99999)$$, '42501', null, 'mechanic cannot slip in a second quote');

set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select total from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 6750::numeric, 'driver reads the quote');
select is_empty($$update public.quotes set total = 1 where job_id = 'aaaaaaaa-1111-0000-0000-000000000001' returning 1$$, 'driver cannot lower the price');
select is_empty($$update public.quotes set status = 'accepted' where job_id = 'aaaaaaaa-1111-0000-0000-000000000001' returning 1$$, 'driver cannot mark the quote accepted directly');
select lives_ok($$select public.accept_quote('aaaaaaaa-1111-0000-0000-000000000001')$$, 'driver accepts through the rpc');
select is((select total from public.quotes where job_id = 'aaaaaaaa-1111-0000-0000-000000000001'), 6750::numeric, 'accepted at the price the mechanic sent');
select is((select status::text from public.jobs where id = 'aaaaaaaa-1111-0000-0000-000000000001'), 'accepted', 'job accepted');

select * from finish();
rollback;
