import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  LIVE_FR_SOURCES,
  mergeLiveSearchResults,
} from '../src/domain/liveCatalogSearch.ts';
import { SUWAYOMI_EXTENSION_SITES } from '../src/domain/suwayomiExtensions.ts';
import { SUWAYOMI_EXTENSIONS } from '../server/src/sources/suwayomi-extensions.ts';

const read = (relativePath: string) => fs.readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');

test('mergeLiveSearchResults deduplicates titles, prioritizes FR sources, and matches canonical ids', () => {
  const canonical = [
    { id: 77, title: 'Solo Leveling', aliases: ['Na Honjaman Level Up'] },
  ];
  const raw = [
    { id: 'sl-en', source: 'mangapill' as const, title: 'Solo Leveling', coverUrl: 'https://en.example/sl.jpg', author: null },
    { id: 'sl-fr', source: 'mangasorigines' as const, title: 'Solo Leveling!', coverUrl: 'https://fr.example/sl.jpg', author: 'Chugong' },
    { id: 'kb-fr', source: 'suwayomi' as const, title: 'Kagurabachi', coverUrl: '/api/extract/suwayomi/thumbnail/9', author: 'Takeru' },
    { id: 'op-en', source: 'mangakatana' as const, title: 'Only English Title', coverUrl: 'https://en.example/op.jpg' },
  ];

  const merged = mergeLiveSearchResults(raw, canonical);
  assert.equal(merged.length, 3);

  // FR multi-source group ranks first
  assert.equal(merged[0].title, 'Solo Leveling');
  assert.equal(merged[0].primarySource, 'mangasorigines');
  assert.equal(merged[0].isFrenchPrimary, true);
  assert.equal(merged[0].canonicalId, 77);
  assert.equal(merged[0].sources.length, 2);
  assert.equal(merged[0].sources[0].isFrench, true);
  assert.equal(merged[0].sources[1].isFrench, false);

  // Suwayomi FR ranks before EN-only
  assert.equal(merged[1].primarySource, 'suwayomi');
  assert.equal(merged[2].isFrenchPrimary, false);
  assert.ok(LIVE_FR_SOURCES.includes('suwayomi'));
});

test('suwayomi is wired across server, frontend sources, memberImages, and Search', () => {
  assert.match(read('server/src/sources/index.ts'), /suwayomi:\s*suwayomiExtractor/);
  assert.match(read('src/integrations/sources/index.ts'), /suwayomi:\s*suwayomiSource/);
  assert.match(read('src/integrations/common/memberImages.ts'), /\/api\/extract\/suwayomi\//);
  assert.match(read('src/pages/Search.tsx'), /live-search-trigger/);
  assert.match(read('src/pages/Search.tsx'), /mergeLiveSearchResults/);
});

test('each named extension has the same id and name on the site and on the server', () => {
  const pairs = (list: ReadonlyArray<{ id: string; name: string }>) => list.map(({ id, name }) => `${id}:${name}`);
  assert.deepEqual(pairs(SUWAYOMI_EXTENSION_SITES), pairs(SUWAYOMI_EXTENSIONS));
});

test('an extension result counts as French and is shown before the generic Suwayomi entry', () => {
  const [group] = mergeLiveSearchResults([
    { id: '9', source: 'suwayomi', title: 'Kagurabachi', coverUrl: null },
    { id: 'abc', source: 'rimuscans', title: 'Kagurabachi', coverUrl: null },
  ]);
  assert.equal(group.primarySource, 'rimuscans');
  assert.equal(group.isFrenchPrimary, true);
});
