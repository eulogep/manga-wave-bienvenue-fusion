import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
const worker = read('functions/source-sync/index.ts');
const migration = read('migrations/20261229090000_source_sync_single_job.sql');

test('the worker never queues a successor by itself', () => {
  // Two separate calls are what created the duplicates and lost sources of September 2026.
  assert.doesNotMatch(worker, /enqueue_source_sync/);
  assert.match(worker, /rpc\("finish_source_sync"/);
  // The only bare removal left is the one of an unknown source, which has no successor.
  assert.equal(worker.match(/complete_source_sync/g)?.length, 1);
});

test('only accepted sources are put back in the queue', () => {
  const list = (name: string) => [...(worker.match(new RegExp(`${name} = [^[]*\\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(/"(\w+)"/g)].map((match) => match[1]);
  const accepted = list('SOURCE_IDS');
  const always = list('ALWAYS_QUEUED');
  assert.ok(always.includes('crunchyscan'));
  assert.deepEqual(always.filter((source) => !accepted.includes(source)), []);
});

test('the migration only adds functions, for the server alone, and purges nothing', () => {
  assert.doesNotMatch(migration, /\b(drop|truncate|delete from|alter)\b/i);
  assert.equal(migration.match(/pg_advisory_xact_lock/g)?.length, 2);
  for (const signature of ['finish_source_sync(bigint, integer, boolean)', 'ensure_source_sync_jobs(text[])']) {
    assert.ok(migration.includes(`revoke all on function public.${signature} from public, anon, authenticated;`));
    assert.ok(migration.includes(`grant execute on function public.${signature} to service_role;`));
  }
});
