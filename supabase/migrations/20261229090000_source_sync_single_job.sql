-- One job per source in the sync queue.
--
-- The worker used to finish a job with two separate calls: remove it, then queue the next one. When
-- the database timed out between 8 and 14 September 2026, one of the two failed unnoticed:
--   * removal failed: the job was read again and queued a second successor, for ever (19 MangaDex
--     jobs, 5 AsuraScans);
--   * queueing failed: the source silently left the sync (CrunchyScan).
--
-- Both steps now happen in one transaction, and a successor is only queued when the source has no
-- other job. Existing duplicates therefore disappear by themselves, one per run: nothing is purged.
--
-- Purely additive: the previous functions stay, so the worker already online keeps working.
-- Deployment order: this migration first, then the source-sync function.

create or replace function public.finish_source_sync(
  message_id bigint,
  delay_seconds integer default 900,
  archive_message boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = public, pgmq
as $$
declare
  v_job jsonb;
begin
  -- Two duplicates finishing together must see each other, or both (or none) would queue a successor.
  perform pg_advisory_xact_lock(hashtext('source_sync'));

  select queued.message into v_job from pgmq.q_source_sync queued where queued.msg_id = message_id;
  if not found then
    -- Already finished by another run, which took care of the successor.
    return false;
  end if;

  if archive_message then
    perform pgmq.archive('source_sync', message_id);
  else
    perform pgmq.delete('source_sync', message_id);
  end if;

  if not exists (
    select 1 from pgmq.q_source_sync queued where queued.message->>'source' = v_job->>'source'
  ) then
    perform pgmq.send('source_sync', v_job, greatest(delay_seconds, 0));
  end if;
  return true;
end;
$$;

-- Queues a job for each given source that has none. A job being processed stays in the table until it
-- is finished, so a source at work is never queued twice.
create or replace function public.ensure_source_sync_jobs(sources text[])
returns integer
language plpgsql
security definer
set search_path = public, pgmq
as $$
declare
  v_source text;
  v_added integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('source_sync'));
  for v_source in
    select distinct wanted.source_id
    from unnest(sources) as wanted(source_id)
    where not exists (
      select 1 from pgmq.q_source_sync queued where queued.message->>'source' = wanted.source_id
    )
  loop
    perform pgmq.send('source_sync', jsonb_build_object('type', 'SYNC_SOURCE', 'source', v_source), 0);
    v_added := v_added + 1;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.finish_source_sync(bigint, integer, boolean) from public, anon, authenticated;
revoke all on function public.ensure_source_sync_jobs(text[]) from public, anon, authenticated;
grant execute on function public.finish_source_sync(bigint, integer, boolean) to service_role;
grant execute on function public.ensure_source_sync_jobs(text[]) to service_role;
