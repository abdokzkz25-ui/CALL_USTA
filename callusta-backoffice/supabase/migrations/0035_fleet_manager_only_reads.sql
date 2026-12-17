-- The "fleet_manager reads own fleet's ..." policies only compared fleet_id.
-- A fleet driver has the same fleet_id, so any driver who joined could read
-- their colleagues' jobs, locations and prices, the fleet's invoices, and
-- unused invite tokens. Add the role check the policy names promise.
-- (0028 fixed the same omission on the approval policy.)

alter policy "jobs: fleet_manager reads own fleet's jobs" on public.jobs
  using (public.current_role()::text = 'fleet_manager' and fleet_id = public.current_fleet_id());

alter policy "quotes: fleet_manager reads own fleet's job quotes" on public.quotes
  using (
    public.current_role()::text = 'fleet_manager'
    and exists (
      select 1 from public.jobs j
      where j.id = quotes.job_id and j.fleet_id = public.current_fleet_id()
    )
  );

alter policy "fleet_invoices: fleet_manager reads own fleet's invoices" on public.fleet_invoices
  using (public.current_role()::text = 'fleet_manager' and fleet_id = public.current_fleet_id());

alter policy "fleet_invites: fleet_manager reads own fleet's invites" on public.fleet_invites
  using (public.current_role()::text = 'fleet_manager' and fleet_id = public.current_fleet_id());

alter policy "fleet_drivers: fleet_manager reads own fleet" on public.fleet_drivers
  using (
    driver_id = auth.uid()
    or (public.current_role()::text = 'fleet_manager' and fleet_id = public.current_fleet_id())
  );
