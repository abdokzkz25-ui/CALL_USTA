-- Preserve application and audit history that is linked directly to Auth users
-- or to a user's reviewer/actor identity before allowing hard deletion.
create or replace function public.admin_prepare_user_removal(p_target_id uuid, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role;
  v_status text;
  v_fleet_id uuid;
  v_email text;
  v_blockers text[] := array[]::text[];
  v_mode text;
begin
  if v_actor is null or public.current_role() <> 'admin' then
    raise exception 'Admin role required.' using errcode = '42501';
  end if;
  if p_target_id is null or p_target_id = v_actor
     or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Invalid account removal.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(761904112);
  select role, account_status, fleet_id, email into v_role, v_status, v_fleet_id, v_email
  from public.profiles where id = p_target_id for update;
  if not found then raise exception 'Account not found.' using errcode = 'P0002'; end if;
  if v_role = 'admin' and v_status = 'active' then
    if (select count(*) from public.profiles where role = 'admin' and account_status = 'active') <= 1 then
      raise exception 'The last active admin cannot be removed.' using errcode = '23514';
    end if;
  end if;

  if v_fleet_id is not null then v_blockers := array_append(v_blockers, 'fleet_association'); end if;
  if exists (select 1 from public.vehicles where driver_id = p_target_id) then v_blockers := array_append(v_blockers, 'vehicles'); end if;
  if exists (select 1 from public.jobs where driver_id = p_target_id or mechanic_id = p_target_id
    or range_approved_by = p_target_id or quote_approved_by = p_target_id or tow_approved_by = p_target_id
    or handoff_mechanic_id = p_target_id or tow_driver_id = p_target_id or towing_company_id = p_target_id) then
    v_blockers := array_append(v_blockers, 'jobs');
  end if;
  if exists (select 1 from public.quotes where mechanic_id = p_target_id) then v_blockers := array_append(v_blockers, 'quotes'); end if;
  if exists (select 1 from public.reviews where author_id = p_target_id) then v_blockers := array_append(v_blockers, 'reviews'); end if;
  if exists (select 1 from public.chat_messages where sender_id = p_target_id) then v_blockers := array_append(v_blockers, 'messages'); end if;
  if exists (select 1 from public.mechanic_profiles where id = p_target_id) then v_blockers := array_append(v_blockers, 'mechanic_profile'); end if;
  if exists (select 1 from public.towing_company_profiles where id = p_target_id) then v_blockers := array_append(v_blockers, 'towing_profile'); end if;
  if exists (select 1 from public.fleet_drivers where driver_id = p_target_id) then v_blockers := array_append(v_blockers, 'fleet_membership'); end if;
  if exists (select 1 from public.fleet_invites where created_by = p_target_id or used_by = p_target_id) then v_blockers := array_append(v_blockers, 'fleet_invites'); end if;
  if exists (select 1 from public.verification_reviews where user_id = p_target_id or reviewed_by = p_target_id) then v_blockers := array_append(v_blockers, 'verification_reviews'); end if;
  if exists (select 1 from public.tow_company_members where user_id = p_target_id) then v_blockers := array_append(v_blockers, 'towing_membership'); end if;
  if exists (select 1 from public.support_tickets where subject_id = p_target_id or assigned_agent_id = p_target_id) then v_blockers := array_append(v_blockers, 'support_tickets'); end if;
  if exists (select 1 from public.account_requests where created_by = p_target_id or reviewed_by = p_target_id) then v_blockers := array_append(v_blockers, 'account_requests'); end if;
  if exists (select 1 from public.fleets where reviewed_by = p_target_id) then v_blockers := array_append(v_blockers, 'fleet_reviews'); end if;
  if exists (select 1 from public.admin_user_audit where actor_id = p_target_id) then v_blockers := array_append(v_blockers, 'admin_audit'); end if;
  if exists (select 1 from public.agent_runs where user_id = p_target_id) then v_blockers := array_append(v_blockers, 'agent_runs'); end if;
  if exists (select 1 from storage.objects where owner_id = p_target_id::text) then v_blockers := array_append(v_blockers, 'uploaded_files'); end if;

  -- Suspend the profile before returning so role-gated RLS and web routes
  -- stop granting access while the Auth Admin operation runs.
  update public.profiles set account_status = 'suspended' where id = p_target_id;
  if cardinality(v_blockers) > 0 then
    v_mode := 'anonymize';
    update public.profiles
      set full_name = 'Deleted user', email = 'removed+' || p_target_id::text || '@privacy.invalid', phone = null,
          declared_fleet_name = null, declared_fleet_mc_dot = null, anonymized_at = now()
    where id = p_target_id;
    update public.account_requests
      set name = 'Deleted user', email = null,
          phone = '05' || lpad(floor(random() * 1000000000)::bigint::text, 9, '0'),
          updated_at = now()
      where created_by = p_target_id;
    insert into public.admin_user_audit (actor_id, target_user_id, action, prior_role, new_role, prior_status, new_status, reason)
    values (v_actor, p_target_id, 'anonymized', v_role, v_role, v_status, 'suspended', btrim(p_reason));
  else
    v_mode := 'delete';
    insert into public.admin_user_audit (actor_id, target_user_id, action, prior_role, new_role, prior_status, new_status, reason)
    values (v_actor, p_target_id, 'delete_requested', v_role, null, v_status, 'deleted', btrim(p_reason));
  end if;

  return jsonb_build_object('mode', v_mode, 'email', v_email, 'blockers', to_jsonb(v_blockers));
end;
$$;
revoke all on function public.admin_prepare_user_removal(uuid, text) from public, anon;
grant execute on function public.admin_prepare_user_removal(uuid, text) to authenticated;
