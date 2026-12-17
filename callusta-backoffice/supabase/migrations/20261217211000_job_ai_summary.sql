-- What the AI assistant understood reaches the usta.
--
-- The app sends a Turkish summary and safety flags with the request, but `jobs`
-- had no columns for them, so with real accounts the usta never saw a warning
-- such as "someone is injured". Set once on insert; guard_job_update (0032)
-- already refuses later changes by a client.

alter table public.jobs
  add column description_tr text check (char_length(description_tr) <= 2000),
  add column safety_flags text[] not null default '{}'
    check (safety_flags <@ array['blocking_traffic', 'fire_smoke', 'highway_shoulder', 'injury', 'hazardous_load']);
