-- The photo of a breakdown is visible to whoever may read the job.
--
-- 0006 let only the driver and the assigned mechanic read it. But a mechanic
-- gives the price range to get the job, so they were never shown the photo they
-- price from, and a towing company could never see it at all.
-- The subquery runs under the caller's own RLS on jobs, so an open job's photo
-- is seen by the providers who can claim it, and by nobody else once it is taken.

drop policy "job-media: job participants read" on storage.objects;

create policy "job-media: read with the job"
  on storage.objects for select
  using (
    bucket_id = 'job-media'
    and exists (
      select 1 from public.jobs j
      where j.id::text = (storage.foldername(name))[1]
    )
  );
