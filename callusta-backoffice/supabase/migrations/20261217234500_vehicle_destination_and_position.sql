-- Destination (typed or from CSV) and last reported position per vehicle.
-- ponytail: last position only, on the vehicle row; add a pings table if trip
-- history or sub-minute updates are needed.
alter table public.fleet_vehicles
  add column destination text check (char_length(btrim(destination)) between 1 and 240),
  add column last_lat numeric(9, 6) check (last_lat between -90 and 90),
  add column last_lng numeric(9, 6) check (last_lng between -180 and 180),
  add column last_place text check (char_length(last_place) <= 120),
  add column last_motion text check (last_motion in ('moving', 'stopped')),
  add column last_seen_at timestamptz,
  add constraint fleet_vehicles_position_complete
    check (num_nulls(last_lat, last_lng, last_motion, last_seen_at) in (0, 4));

-- Managers may edit the destination; positions stay service-role only.
grant update (destination) on public.fleet_vehicles to authenticated;

alter table public.account_request_trucks
  add column destination text check (char_length(btrim(destination)) between 1 and 240);

-- Latest body (20261217190000) plus destination.
create or replace function public.add_fleet_vehicles(p_fleet_id uuid, p_rows jsonb, p_request_id uuid default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.fleet_depots (fleet_id, name, address, latitude, longitude)
  select distinct on (lower(btrim(r.depot_name)), lower(btrim(r.depot_address)))
    p_fleet_id, btrim(r.depot_name), btrim(r.depot_address), r.depot_latitude, r.depot_longitude
  from jsonb_to_recordset(p_rows) as r(
    depot_name text, depot_address text, depot_latitude numeric, depot_longitude numeric)
  order by lower(btrim(r.depot_name)), lower(btrim(r.depot_address))
  on conflict (fleet_id, lower(name), lower(address)) do nothing;

  insert into public.fleet_vehicles
    (fleet_id, depot_id, plate, truck_type, make, model, year, destination, source_request_id)
  select p_fleet_id, d.id, btrim(r.plate), btrim(r.truck_type),
    nullif(btrim(r.make), ''), nullif(btrim(r.model), ''), r.year,
    nullif(btrim(r.destination), ''), p_request_id
  from jsonb_to_recordset(p_rows) as r(
    plate text, truck_type text, make text, model text, year smallint,
    depot_name text, depot_address text, destination text)
  left join public.fleet_depots d
    on d.fleet_id = p_fleet_id
   and lower(d.name) = lower(btrim(r.depot_name))
   and lower(d.address) = lower(btrim(r.depot_address));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- The signup application stores the same CSV; patch only its insert so the
-- rest of the live function body is kept as is.
do $patch$
declare
  v_def text := pg_catalog.pg_get_functiondef(
    'public.submit_fleet_account_request(text, text, text, text, integer, jsonb)'::regprocedure);
begin
  v_def := replace(v_def, 'depot_latitude, depot_longitude', 'depot_latitude, depot_longitude, destination');
  v_def := replace(v_def, '(v_row ->> ''depot_longitude'')::numeric',
    '(v_row ->> ''depot_longitude'')::numeric, nullif(btrim(v_row ->> ''destination''), '''')');
  if v_def not like '%depot_longitude, destination%' or v_def not like '%v_row ->> ''destination''%' then
    raise exception 'submit_fleet_account_request changed; patch did not apply';
  end if;
  execute v_def;
end;
$patch$;
