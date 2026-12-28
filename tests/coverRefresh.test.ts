import assert from 'node:assert/strict';
import test from 'node:test';
import { batchAt, findNewCovers, type CoverRow } from '../supabase/functions/_shared/cover-refresh.ts';

const row = (id: number): CoverRow => ({ mappingId: id, mangaId: id, sourceMangaId: `serie-${id}`, title: `Série ${id}`, cover: `https://cdn/${id}.old.webp` });
const loads = async () => true;

test('a cover follows the address the source now gives for the same series', async () => {
  const search = async () => [{ id: 'serie-10', coverUrl: 'https://cdn/10.webp' }, { id: 'serie-1', coverUrl: 'https://cdn/1.new.webp' }, { id: 'serie-2', coverUrl: 'https://cdn/2.old.webp' }];
  assert.deepEqual(await findNewCovers([row(1), row(2)], { search, loads }), [{ row: row(1), cover: 'https://cdn/1.new.webp' }]);
});

test('a missing answer, another series or a broken picture changes nothing', async () => {
  const none = async (found: { id: string; coverUrl: string | null }[], works = true) =>
    assert.deepEqual(await findNewCovers([row(1)], { search: async () => found, loads: async () => works }), []);
  await none([]);
  await none([{ id: 'serie-1', coverUrl: null }]);
  await none([{ id: 'serie-1-spin-off', coverUrl: 'https://cdn/x.webp' }]);
  await none([{ id: 'serie-1', coverUrl: 'https://cdn/1.new.webp' }], false);
});

test('a source that fails on one series does not stop the others', async () => {
  const search = async (title: string) => {
    if (title === 'Série 1') throw new Error('source en panne');
    return [{ id: 'serie-2', coverUrl: 'https://cdn/2.new.webp' }];
  };
  assert.deepEqual((await findNewCovers([row(1), row(2)], { search, loads })).map(({ row: { mangaId } }) => mangaId), [2]);
});

test('successive runs go through the whole catalogue', () => {
  const rows = Array.from({ length: 76 }, (_, index) => index);
  const start = Date.parse('2026-12-28T10:07:00Z');
  const seen = new Set(Array.from({ length: 16 }, (_, run) => batchAt(rows, start + run * 15 * 60_000)).flat());
  assert.equal(seen.size, 76);
  assert.deepEqual(batchAt([], start), []);
});
