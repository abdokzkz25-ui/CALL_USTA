-- redeem_fleet_invite (0023) linked the profile but never wrote fleet_drivers,
-- which is what the manager's roster reads, so a driver who joined did not
-- appear. Also: only drivers can redeem, the invite row is locked, and the
-- trusted-call flag is reset like in 0025/0026.
create or replace function public.redeem_fleet_invite(p_token uuid)
returns public.profiles
language plpgsql security definer
set search_path = public
as $$
declare
  invite public.fleet_invites;
  updated_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Must be signed in to join a fleet.';
  end if;

  if public.current_role()::text <> 'driver' then
    raise exception 'Only a driver account can join a fleet with this link.';
  end if;

  -- Lock the row so two people cannot use the same link at once.
  select * into invite from public.fleet_invites where token = p_token for update;
  if not found then
    raise exception 'Invalid join link.';
  end if;
  if invite.used_by is not null then
    raise exception 'This join link has already been used.';
  end if;
  if invite.expires_at < now() then
    raise exception 'This join link has expired — ask your fleet manager for a new one.';
  end if;
  if (select fleet_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'This account is already linked to a fleet.';
  end if;

  perform set_config('callusta.internal_trusted_call', 'true', true);

  update public.profiles
  set fleet_id = invite.fleet_id, employment_type = 'company-driver'
  where id = auth.uid()
  returning * into updated_profile;

  perform set_config('callusta.internal_trusted_call', 'false', true);

  insert into public.fleet_drivers (fleet_id, driver_id)
  values (invite.fleet_id, auth.uid())
  on conflict do nothing;

  update public.fleet_invites
  set used_by = auth.uid(), used_at = now()
  where id = invite.id;

  return updated_profile;
end;
$$;
