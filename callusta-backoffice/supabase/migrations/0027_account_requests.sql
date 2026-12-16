-- Public /hesap request form (waitlist + fleet/usta applications). Anyone may
-- submit, nobody but support/admin may read. The only write path is the
-- security definer function below (no insert policy on the table), which
-- dedupes per (type, phone) and rate-limits globally per hour.

create table public.account_requests (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('bireysel', 'esnaf', 'filo', 'usta')),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (phone ~ '^0?5[0-9]{9}$'),
  company text not null default '' check (char_length(company) <= 120),
  extra text not null default '' check (char_length(extra) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (type, phone)
);

alter table public.account_requests enable row level security;

create policy "account_requests: support/admin read"
  on public.account_requests for select
  using (public.current_role() in ('support_agent', 'admin'));

create index account_requests_created_at_idx on public.account_requests (created_at);

create function public.submit_account_request(
  p_type text, p_name text, p_phone text, p_company text, p_extra text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  -- ponytail: one global bucket; per-IP limiting needs the edge, add if abused.
  if (select count(*) from public.account_requests
      where updated_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many requests, try again later.' using errcode = '54000';
  end if;

  insert into public.account_requests (type, name, phone, company, extra)
  values (p_type, btrim(p_name), p_phone, btrim(coalesce(p_company, '')), btrim(coalesce(p_extra, '')))
  on conflict (type, phone) do update
    set name = excluded.name, company = excluded.company, extra = excluded.extra, updated_at = now();
end;
$$;

revoke execute on function public.submit_account_request(text, text, text, text, text) from public;
-- Public by design (landing-page form); rate-limited above.
grant execute on function public.submit_account_request(text, text, text, text, text) to anon, authenticated;
