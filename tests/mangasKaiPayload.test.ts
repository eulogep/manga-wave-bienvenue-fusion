import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMangasKaiPayload } from '../server/src/lib/mangaskai-payload.ts';

const payload = JSON.stringify([
  { work: 1, other: 14 },
  { slug: 2, genres: 3, auteurs: 5, chapitres: 7 }, 'solo', [4], 'Action', [6], { nom: 13 },
  [8, 11], { slug: 9, ext: 10, date: 12 }, 'chapitre-2-5', '', { slug: 15, ext: 10, date: 12 }, 1797395047, 'Chugong',
  { slug: 16, chapitres: 17 }, 'chapitre-1', 'autre', [18], { slug: 19, ext: 10, date: 12 }, 'chapitre-99',
]);

test('reads every chapter of the requested work and none from its neighbours', () => {
  const work = parseMangasKaiPayload(payload, 'solo');
  assert.deepEqual(work?.chapters.map(({ number }) => number), ['2.5', '1']);
  assert.equal(work?.chapters[0].date.slice(0, 4), '2026');
  assert.deepEqual([work?.genres, work?.author], [['Action'], 'Chugong']);
});

test('gives up quietly when the page format changes', () => {
  assert.equal(parseMangasKaiPayload(null, 'solo'), null);
  assert.equal(parseMangasKaiPayload('{oops', 'solo'), null);
  assert.equal(parseMangasKaiPayload(payload, 'inconnu'), null);
});
