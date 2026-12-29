import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertSafeSuwayomiAssetPath,
  assertSafeSuwayomiId,
  assertSafeSuwayomiSourceId,
  buildSuwayomiIconProxyUrl,
  buildSuwayomiPageProxyUrl,
  buildSuwayomiThumbnailProxyUrl,
  filterSuwayomiSourcesByLang,
  normalizeSuwayomiDetail,
  normalizeSuwayomiSearchNodes,
  resolveSuwayomiConfig,
} from '../dist/sources/suwayomi.js';

test('resolveSuwayomiConfig parses Bearer/Basic auth, langs, and rejects invalid protocols', () => {
  assert.equal(resolveSuwayomiConfig({}), null);
  assert.throws(() => resolveSuwayomiConfig({ SUWAYOMI_API_URL: 'ftp://example.com' }));

  const bearer = resolveSuwayomiConfig({
    SUWAYOMI_API_URL: 'http://localhost:4567/',
    SUWAYOMI_AUTH_TOKEN: 'secret-token',
    SUWAYOMI_LANGS: 'fr, en, FR',
    SUWAYOMI_MAX_SOURCES: '8',
  });
  assert.deepEqual(bearer, {
    baseUrl: 'http://localhost:4567',
    authHeader: 'Bearer secret-token',
    langs: ['fr', 'en'],
    maxSources: 8,
  });

  const basic = resolveSuwayomiConfig({
    SUWAYOMI_API_URL: 'https://suwayomi.example.com',
    SUWAYOMI_USERNAME: 'admin',
    SUWAYOMI_PASSWORD: 'pw',
  });
  assert.ok(basic?.authHeader?.startsWith('Basic '));
  assert.deepEqual(basic?.langs, ['fr']);
});

test('Suwayomi ID and proxy helpers reject traversal and non-numeric values', () => {
  assert.equal(assertSafeSuwayomiId('42'), '42');
  assert.throws(() => assertSafeSuwayomiId('../etc'));
  assert.equal(assertSafeSuwayomiSourceId('4803238581797687746'), '4803238581797687746');
  assert.throws(() => assertSafeSuwayomiSourceId('abc/../1'));
  assert.equal(
    buildSuwayomiIconProxyUrl('4803238581797687746'),
    '/api/extract/suwayomi/icon/4803238581797687746',
  );
  assert.equal(buildSuwayomiIconProxyUrl('bad'), null);
  assert.equal(buildSuwayomiThumbnailProxyUrl(42), '/api/extract/suwayomi/thumbnail/42');
  assert.equal(buildSuwayomiThumbnailProxyUrl('bad'), null);
  assert.equal(buildSuwayomiPageProxyUrl(77, 3), '/api/extract/suwayomi/page/77/3');

  assert.equal(
    assertSafeSuwayomiAssetPath('/api/v1/manga/12/chapter/3/page/0'),
    '/api/v1/manga/12/chapter/3/page/0',
  );
  assert.throws(() => assertSafeSuwayomiAssetPath('https://evil.example/img.png'));
  assert.throws(() => assertSafeSuwayomiAssetPath('/api/v1/../secret'));
});

test('filterSuwayomiSourcesByLang prioritizes configured languages and filters NSFW', () => {
  const sources = [
    { id: '1', name: 'English Source', lang: 'en', isNsfw: false },
    { id: '2', name: 'NSFW FR', lang: 'fr', isNsfw: true },
    { id: '3', name: 'Sushi FR', lang: 'fr', isNsfw: false },
    { id: '4', name: 'MangaDex FR', lang: 'fr', isNsfw: false },
    { id: '5', name: 'Spanish Source', lang: 'es', isNsfw: false },
  ];
  const filtered = filterSuwayomiSourcesByLang(sources, ['fr', 'en'], 3);
  assert.deepEqual(filtered.map((s) => s.id), ['4', '3', '1']);
});

test('normalizeSuwayomiSearchNodes and normalizeSuwayomiDetail build clean proxy payloads', () => {
  const search = normalizeSuwayomiSearchNodes(
    [
      { id: 10, title: 'Kagurabachi', status: 'ONGOING', genre: ['Action'], author: 'Takeru' },
      { id: 10, title: 'Kagurabachi', status: 'ONGOING' },
      { id: 'invalid', title: 'Ignored' },
    ],
    'http://localhost:4567',
  );
  assert.equal(search.length, 1);
  assert.equal(search[0].coverUrl, '/api/extract/suwayomi/thumbnail/10');
  assert.equal(search[0].status, 'ongoing');

  const detail = normalizeSuwayomiDetail(
    {
      id: 10,
      title: 'Kagurabachi',
      status: 'COMPLETED',
      author: 'Takeru',
      description: 'Une lame maudite.',
      genre: ['Action', 'Fantasy'],
      source: { lang: 'fr' },
    },
    [
      { id: 101, name: 'Chapitre 1', chapterNumber: 1, uploadDate: 1700000000, sourceOrder: 1 },
      { id: 102, name: 'Chapitre 12.5', chapterNumber: -1, uploadDate: 1700003600000, sourceOrder: 2 },
    ],
    'http://localhost:4567',
  );
  assert.equal(detail.status, 'completed');
  assert.equal(detail.chapters.length, 2);
  assert.equal(detail.chapters[0].chapterNumber, '12.5');
  assert.equal(detail.chapters[1].chapterNumber, '1');
  assert.equal(detail.chapters[0].language, 'fr');
});
