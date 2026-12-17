-- Let authorized staff review pending fleet accounts from the back office.
-- The existing fleets table remains the source of truth for approval status.

alter table public.fleets
  add column review_note text check (review_note is null or char_length(review_note) <= 500);

create policy "fleets: support/admin review status"
  on public.fleets for update
  using (public.current_role() in ('support_agent', 'admin'))
  with check (public.current_role() in ('support_agent', 'admin'));
