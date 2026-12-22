import assert from 'node:assert/strict';
import test from 'node:test';
import { resourceIdFromSegments } from '../server/src/lib/resource-id.ts';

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
