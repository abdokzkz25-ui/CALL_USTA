-- Preserve the existing atomic claim_job('tow') client path after 0032 added
-- a trigger guard for towing_company_id assignments. Only the authenticated
-- claim RPC receives the transaction-local bypass; its original role and
-- job-state checks remain in the implementation function.

alter function public.claim_job(uuid, text, numeric, numeric, text, jsonb, numeric)
  rename to claim_job_unchecked;

revoke all on function public.claim_job_unchecked(uuid, text, numeric, numeric, text, jsonb, numeric)
  from public, anon, authenticated;

create function public.claim_job(
  p_job_id uuid,
  p_kind text,
  p_range_min numeric default null,
  p_range_max numeric default null,
  p_range_comment text default null,
  p_line_items jsonb default '[]',
  p_total numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;

  if p_kind = 'tow' then
    raise exception 'Tow assignments must use the authorized towing RPC.'
      using errcode = '42501';
  end if;

  perform pg_catalog.set_config('app.tow_assignment', 'on', true);
  perform public.claim_job_unchecked(
    p_job_id, p_kind, p_range_min, p_range_max, p_range_comment, p_line_items, p_total
  );
  perform pg_catalog.set_config('app.tow_assignment', '', true);
end;
$$;

revoke all on function public.claim_job(uuid, text, numeric, numeric, text, jsonb, numeric)
  from public, anon;
grant execute on function public.claim_job(uuid, text, numeric, numeric, text, jsonb, numeric)
  to authenticated;
