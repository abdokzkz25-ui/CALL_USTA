-- Global AI spend kill switch + definer hardening for create_fleet_self_serve.

-- Total cost of today's (UTC) agent runs. Server-only (service role).
create function public.rpc_spent_today_usd()
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select coalesce(sum(cost_usd), 0)
  from public.agent_runs
  where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;

revoke execute on function public.rpc_spent_today_usd() from public, anon, authenticated;
grant execute on function public.rpc_spent_today_usd() to service_role;

-- 0025's create_fleet_self_serve, unchanged except: search_path = '' (all
-- names qualified; auth.uid and set_config resolve via auth / pg_catalog) and
-- the trusted-call flag is reset at the end like set_initial_role does.
create or replace function public.create_fleet_self_serve(
  p_fleet_name text,
  p_mc_dot_number text,
  p_billing_contact_name text,
  p_billing_contact_email text,
  p_payment_method_id uuid
)
returns public.fleets
language plpgsql security definer
set search_path = ''
as $$
declare
  new_fleet public.fleets;
begin
  if auth.uid() is null then
    raise exception 'Must be signed in to create a fleet.';
  end if;

  if (select role from public.profiles where id = auth.uid()) <> 'driver' then
    raise exception 'This account is already a fleet manager, or another role — cannot create a second fleet.';
  end if;

  if (select fleet_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'This account is already linked to a fleet.';
  end if;

  insert into public.fleets (
    name, mc_dot_number, billing_contact_name, billing_contact_email, payment_method_id, status
  ) values (
    p_fleet_name, p_mc_dot_number, p_billing_contact_name, p_billing_contact_email, p_payment_method_id, 'pending'
  ) returning * into new_fleet;

  perform set_config('callusta.internal_trusted_call', 'true', true);

  update public.profiles
  set role = 'fleet_manager', fleet_id = new_fleet.id, role_chosen = true
  where id = auth.uid();

  perform set_config('callusta.internal_trusted_call', 'false', true);

  return new_fleet;
end;
$$;
