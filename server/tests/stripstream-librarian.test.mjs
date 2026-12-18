import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertSafeStripstreamId,
  buildStripstreamPageProxyUrls,
  buildStripstreamThumbnailProxyUrl,
  normalizeStripstreamSearchPayload,
  normalizeStripstreamSeriesDetail,
  resolveStripstreamConfig,
} from '../dist/sources/stripstream-librarian.js';

test('resolveStripstreamConfig handles disabled, valid HTTP/HTTPS, and rejects invalid protocols', () => {
  assert.equal(resolveStripstreamConfig({}), null);
  assert.deepEqual(
    resolveStripstreamConfig({
      STRIPSTREAM_API_URL: 'http://localhost:7080/',
      STRIPSTREAM_API_TOKEN: 'stl_abc_secret',
    }),
    { baseUrl: 'http://localhost:7080', token: 'stl_abc_secret' },
  );
  assert.throws(() => resolveStripstreamConfig({ STRIPSTREAM_API_URL: 'file:///etc/passwd' }));
});

test('assertSafeStripstreamId and proxy URL builders prevent path traversal', () => {
  assert.equal(assertSafeStripstreamId('550e8400-e29b-41d4-a716-446655440000'), '550e8400-e29b-41d4-a716-446655440000');
  assert.throws(() => assertSafeStripstreamId('../admin/tokens'));
  assert.equal(
    buildStripstreamThumbnailProxyUrl('book-123'),
    '/api/extract/stripstream/thumbnail/book-123',
  );
  assert.deepEqual(buildStripstreamPageProxyUrls('book-123', 3), [
    '/api/extract/stripstream/page/book-123/1',
    '/api/extract/stripstream/page/book-123/2',
    '/api/extract/stripstream/page/book-123/3',
  ]);
});

test('normalizeStripstreamSearchPayload maps series_hits with proxied thumbnails', () => {
  const results = normalizeStripstreamSearchPayload({
    series_hits: [
      {
        series_id: 'series-1',
        name: 'Akira',
        first_book_id: 'book-01',
        status: 'completed',
      },
    ],
  }, 'http://localhost:7080');

  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'series-1');
  assert.equal(results[0].title, 'Akira');
  assert.equal(results[0].coverUrl, '/api/extract/stripstream/thumbnail/book-01');
});

test('normalizeStripstreamSeriesDetail maps CBZ/CBR books to chapters cleanly', () => {
  const detail = normalizeStripstreamSeriesDetail('series-1', {
    id: 'series-1',
    name: 'Akira',
    summary: 'Neo-Tokyo 2019.',
    authors: [{ name: 'Katsuhiro Otomo' }],
    genres: [{ name: 'Sci-Fi' }],
    books: [
      { id: 'book-1', volume: 1, title: 'Tome 1', language: 'fr' },
      { id: 'book-2', volume: 2, title: 'Tome 2', language: 'fr' },
    ],
  }, 'http://localhost:7080');

  assert.equal(detail.title, 'Akira');
  assert.equal(detail.author, 'Katsuhiro Otomo');
  assert.deepEqual(detail.genres, ['Sci-Fi']);
  assert.equal(detail.chapters.length, 2);
  assert.equal(detail.chapters[0].chapterNumber, '2');
  assert.equal(detail.chapters[1].id, 'book-1');
});
