import assert from 'node:assert/strict';
import test from 'node:test';
import { pagesLeftLabel, resumeLocation } from '../src/domain/readingMomentum.ts';

test('pagesLeftLabel reports only what the saved position proves', () => {
  assert.equal(pagesLeftLabel({ pageIndex: 0, totalPages: 1 }), null);
  assert.equal(pagesLeftLabel({ pageIndex: 0, totalPages: 0 }), null);
  assert.equal(pagesLeftLabel({ pageIndex: 0, totalPages: 20 }), 'Encore 19 pages');
  assert.equal(pagesLeftLabel({ pageIndex: 14, totalPages: 20 }), 'Plus que 5 pages');
  assert.equal(pagesLeftLabel({ pageIndex: 18, totalPages: 20 }), 'Plus que 1 page');
  assert.equal(pagesLeftLabel({ pageIndex: 19, totalPages: 20 }), 'Chapitre terminé');
  assert.equal(pagesLeftLabel({ pageIndex: 40, totalPages: 20 }), 'Chapitre terminé');
});

test('resumeLocation targets the saved chapter', () => {
  const url = resumeLocation({ source: 'src', mangaId: 'm1', chapterId: 'c9', pageIndex: 4, totalPages: 20, mangaTitle: 'Titre' });
  assert.match(url, /^\/read\/src\/m1\/c9/);
});
