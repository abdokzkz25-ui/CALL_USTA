-- Closes the ways to fake a rating that 0032's update guard does not cover.
--   1. A driver could INSERT a job that was already 'completed' with any
--      mechanic on it, then review that mechanic.
--   2. A driver could DELETE a finished job, which also removed its review.
--   3. A job could be reviewed before completion, any number of times, and by
--      the mechanic themselves (reviews always count toward the mechanic).

-- "manages own" was FOR ALL. Split it: no delete, and a clean start on insert.
-- Each part keeps the role check from 20261217132000: current_role() is null
-- for a suspended account, and an account with another role is not the driver.
drop policy "jobs: driver manages own" on public.jobs;

create policy "jobs: driver reads own"
  on public.jobs for select
  using (driver_id = auth.uid() and public.current_role()::text = 'driver');

create policy "jobs: driver creates own"
  on public.jobs for insert
  with check (
    driver_id = auth.uid()
    and public.current_role()::text = 'driver'
    and status::text = 'requested'
    and mechanic_id is null
    and towing_company_id is null
    and handoff_mechanic_id is null
    and related_job_id is null
    and price_range_min is null
    and price_range_max is null
  );

-- Which columns and status moves are legal is checked by guard_job_update (0032).
create policy "jobs: driver updates own"
  on public.jobs for update
  using (driver_id = auth.uid() and public.current_role()::text = 'driver')
  with check (driver_id = auth.uid() and public.current_role()::text = 'driver');

drop policy "reviews: participant inserts own" on public.reviews;

create policy "reviews: driver reviews a completed job"
  on public.reviews for insert
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.jobs j
      where j.id = job_id and j.driver_id = auth.uid() and j.status::text = 'completed'
    )
  );

create unique index reviews_one_per_author_per_job on public.reviews (job_id, author_id);
