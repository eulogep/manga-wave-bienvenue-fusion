import assert from 'node:assert/strict';
import test from 'node:test';
import { resourceIdFromSegments, workerPath } from '../server/src/lib/resource-id.ts';

// Same splitting as routeParts() in api/extract.ts.
const throughVercel = (id: string) => resourceIdFromSegments(`pages/source/${id}`.split('/').filter(Boolean).slice(2));

test('a chapter identified by its full address reaches the source intact', () => {
  const chapter = 'https://mangaskai.com/manga/kagurabachi/chapitre-143';
  assert.equal(throughVercel(`${chapter}/`), chapter);
  assert.equal(throughVercel(encodeURIComponent(chapter)), chapter);
});

test('other identifiers are left alone', () => {
  assert.equal(throughVercel('kingdom/chapitre-882'), 'kingdom/chapitre-882');
  assert.equal(throughVercel('kagura-bachi-1'), 'kagura-bachi-1');
});

// What the worker's Express route reads back from the address the relay builds.
const throughRelay = (path: string) => workerPath(path.split('/').filter(Boolean)).split('/').map(decodeURIComponent);

test('a chapter identifier containing slashes stays in one piece on its way to the worker', () => {
  assert.deepEqual(throughRelay('pages/mangapill/2-10001000/berserk-chapter-1'), ['pages', 'mangapill', '2-10001000/berserk-chapter-1']);
  assert.deepEqual(
    throughRelay('pages/mangasorigines/https://mangaskai.com/manga/kagurabachi/chapitre-143'),
    ['pages', 'mangasorigines', 'https://mangaskai.com/manga/kagurabachi/chapitre-143'],
  );
  assert.deepEqual(throughRelay('detail/scantrad/black-clover'), ['detail', 'scantrad', 'black-clover']);
});

test('the other worker routes keep their segments', () => {
  assert.equal(workerPath(['suwayomi', 'source', '11', 'browse']), 'suwayomi/source/11/browse');
  assert.equal(workerPath(['suwayomi', 'page', '42', '0']), 'suwayomi/page/42/0');
  assert.equal(workerPath([]), '');
});
