import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isBlockedMixedContent,
  isStripstreamToken,
  nextStripstreamBook,
  normalizeStripstreamUrl,
  parseStripstreamConfig,
  sortStripstreamBooks,
  stripstreamProgressFor,
  stripstreamStartPage,
  stripstreamUrl,
  stripstreamVolumeLabel,
  type StripstreamBook,
} from '../src/domain/stripstream.ts';

const book = (id: string, over: Partial<StripstreamBook> = {}): StripstreamBook => ({
  id, library_id: 'lib', title: `Titre ${id}`, series: 'One Piece', series_id: 's1', volume: null,
  volume_type: 'regular', page_count: 200, thumbnail_url: null, reading_status: 'unread',
  reading_current_page: null, format: 'cbz', ...over,
});

test('normalizes the server address', () => {
  assert.equal(normalizeStripstreamUrl(' biblio.example.fr/ '), 'https://biblio.example.fr');
  assert.equal(normalizeStripstreamUrl('http://192.168.1.10:7080/api/?x=1#y'), 'http://192.168.1.10:7080/api');
  assert.equal(normalizeStripstreamUrl(''), null);
  assert.equal(normalizeStripstreamUrl('ftp://x'), null);
  assert.equal(normalizeStripstreamUrl('nas.local:7080'), 'https://nas.local:7080');
  assert.equal(normalizeStripstreamUrl('https://user:pw@x.fr'), null);
});

test('recognizes Stripstream tokens', () => {
  assert.ok(isStripstreamToken('stl_ab12_s3cr3t-Value'));
  assert.ok(!isStripstreamToken('Bearer stl_ab_x'));
  assert.ok(!isStripstreamToken('abc'));
});

test('blocks http servers from the https site, except on the same machine', () => {
  assert.ok(isBlockedMixedContent('http://192.168.1.10:7080', 'https:'));
  assert.ok(!isBlockedMixedContent('http://localhost:7080', 'https:'));
  assert.ok(!isBlockedMixedContent('https://x.fr', 'https:'));
  assert.ok(!isBlockedMixedContent('http://192.168.1.10:7080', 'http:'));
});

test('reads a saved config only when it is complete and valid', () => {
  assert.deepEqual(parseStripstreamConfig(JSON.stringify({ baseUrl: 'x.fr/', token: 'stl_a_b' })), { baseUrl: 'https://x.fr', token: 'stl_a_b' });
  assert.equal(parseStripstreamConfig(JSON.stringify({ baseUrl: 'x.fr' })), null);
  assert.equal(parseStripstreamConfig('{oops'), null);
  assert.equal(parseStripstreamConfig(null), null);
});

test('builds API URLs on the instance', () => {
  assert.equal(stripstreamUrl('https://x.fr/api', '/books/1/pages/2', { width: 800, q: undefined }), 'https://x.fr/api/books/1/pages/2?width=800');
  assert.equal(stripstreamUrl('https://x.fr', 'series', { q: 'dr agon' }), 'https://x.fr/series?q=dr+agon');
});

test('orders volumes for reading', () => {
  const ordered = sortStripstreamBooks([
    book('hs', { volume_type: 'hs', volume: 1 }),
    book('t10', { volume: 10 }),
    book('t2', { volume: 2 }),
    book('nov', { volume: null, title: 'Sans numéro' }),
  ]);
  assert.deepEqual(ordered.map((b) => b.id), ['t2', 't10', 'nov', 'hs']);
});

test('continues with the volume in progress, else the first unread', () => {
  assert.equal(nextStripstreamBook([book('a', { volume: 1, reading_status: 'read' }), book('b', { volume: 2 }), book('c', { volume: 3, reading_status: 'reading' })])?.id, 'c');
  assert.equal(nextStripstreamBook([book('a', { volume: 1, reading_status: 'read' }), book('b', { volume: 2 })])?.id, 'b');
  assert.equal(nextStripstreamBook([book('a', { reading_status: 'read' })]), null);
});

test('opens a book at its saved page and saves progress', () => {
  assert.equal(stripstreamStartPage(book('a', { reading_status: 'reading', reading_current_page: 42 })), 42);
  assert.equal(stripstreamStartPage(book('a', { reading_status: 'reading', reading_current_page: 999 })), 200);
  assert.equal(stripstreamStartPage(book('a', { reading_status: 'read', reading_current_page: 42 })), 1);
  assert.deepEqual(stripstreamProgressFor(5, 200), { status: 'reading', current_page: 5 });
  assert.deepEqual(stripstreamProgressFor(200, 200), { status: 'read' });
});

test('labels volumes in French', () => {
  assert.equal(stripstreamVolumeLabel(book('a', { volume: 3 })), 'Tome 3');
  assert.equal(stripstreamVolumeLabel(book('a', { volume_type: 'oneshot' })), 'One-shot');
  assert.equal(stripstreamVolumeLabel(book('a', { volume_type: 'hs', volume: 2 })), 'Hors-série 2');
});
