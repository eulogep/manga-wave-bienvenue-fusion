import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveCanonicalDetail } from '../src/domain/canonicalDetailResolution.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261229170000_source_priority.sql');

test('the priority is neutral by default and counted only for an available source', () => {
  assert.match(migration, /priority smallint not null default 0 check \(priority between 0 and 100\)/);
  assert.match(migration, /when components\.eligible then round\(\([\s\S]*?\+ priority\s*\)::numeric, 2\)\s*else 0::numeric/);
  assert.doesNotMatch(migration, /\b(drop|truncate|delete from|update)\b/i);
});

test('each work gets a single first source', () => {
  const rows = [...read('scripts/sql/2026-12-29-version-complete-en-premier.sql').matchAll(/^\s+\((\d+), '(\w+)'\)/gm)];
  assert.equal(rows.length, 16);
  assert.equal(new Set(rows.map(([, id]) => id)).size, 16);
});

test('the complete version opens first, and the French one takes over if it fails', async () => {
  const candidates = [
    { sourceId: 'crunchyscan', sourceMangaId: 'fr', eligible: true, sourceScore: 80.06 },
    { sourceId: 'mangaread', sourceMangaId: 'en', eligible: true, sourceScore: 149.5 },
  ];
  const first = await resolveCanonicalDetail(candidates, async (candidate) => candidate.sourceMangaId);
  assert.equal(first.value, 'en');
  const fallback = await resolveCanonicalDetail(candidates, async (candidate) => {
    if (candidate.sourceId === 'mangaread') throw new Error('panne');
    return candidate.sourceMangaId;
  });
  assert.equal(fallback.value, 'fr');
});
