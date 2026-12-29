import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeKey, encodeKey, namedWork, wordsFromAddress } from '../dist/sources/suwayomi-extensions.js';
import { suwayomiExtractor, suwayomiExtensionExtractors } from '../dist/sources/suwayomi.js';

const RIMU = '203984087587807085';
const BROKEN = '6246540622722483868';

/** A small Suwayomi: `known` works already have a number, the others get one when searched. */
async function withSuwayomi(state, run) {
  const realFetch = globalThis.fetch;
  process.env.SUWAYOMI_API_URL = 'http://suwayomi.test';
  const works = { 7: { id: 7, title: 'Solo Test', url: '/manga/solo-test', source: { id: RIMU, name: 'Rimu Scans', lang: 'fr' } } };
  globalThis.fetch = async (_url, init) => {
    const { query, variables } = JSON.parse(init.body);
    const answer = (data) => new Response(JSON.stringify({ data }));
    if (query.includes('MangaWaveSources')) {
      return answer({ sources: { nodes: [{ id: RIMU, name: 'Rimu Scans', lang: 'fr' }, { id: BROKEN, name: 'FR Manga', lang: 'fr' }] } });
    }
    if (query.includes('FetchSourceManga')) {
      if (variables.input.source === BROKEN) {
        return new Promise((_resolve, reject) => { init.signal.addEventListener('abort', () => reject(init.signal.reason)); });
      }
      state.searched.push(variables.input.query);
      state.known = true;
      return answer({ fetchSourceManga: { mangas: [works[7]] } });
    }
    if (query.includes('FindManga')) return answer({ mangas: { nodes: state.known ? [{ id: 7 }] : [] } });
    if (query.includes('FetchManga(')) return answer({ fetchManga: { manga: { ...works[7], author: 'Autrice', description: 'Résumé' } } });
    if (query.includes('FetchChapters')) return answer({ fetchChapters: { chapters: [{ id: 70, name: 'Chapitre 1', chapterNumber: 1, url: '/read/solo-test/1' }] } });
    if (query.includes('FindChapter')) return answer({ chapters: { nodes: variables.condition.url === '/read/solo-test/1' ? [{ id: 70 }] : [] } });
    if (query.includes('FetchChapterPages')) return answer({ fetchChapterPages: { pages: ['/api/v1/manga/7/chapter/1/page/0'] } });
    throw new Error(`requête inattendue : ${query}`);
  };
  try { await run(); } finally {
    globalThis.fetch = realFetch;
    delete process.env.SUWAYOMI_API_URL;
  }
}

test('identifiers come from the address of the work, not from the numbers of one server', () => {
  const address = '/catalogue/l’épée-à-deux-mains?x=1';
  assert.equal(decodeKey(encodeKey(address)), address);
  assert.match(encodeKey(address), /^[A-Za-z0-9_-]+$/);
  assert.throws(() => decodeKey('../42'));
  assert.deepEqual(namedWork(RIMU, '/manga/a'), { sourceId: 'rimuscans', id: encodeKey('/manga/a') });
  assert.deepEqual(namedWork('4803238581797687746', 'overgeared'), { sourceId: 'mangasorigines', id: 'overgeared' });
  assert.equal(namedWork('999', '/manga/a'), null);
  assert.equal(wordsFromAddress('/manga/solo-max-level/'), 'solo max level');
});

test('a link still opens after Suwayomi was reinstalled and forgot the work', async () => {
  const state = { known: false, searched: [] };
  await withSuwayomi(state, async () => {
    const rimu = suwayomiExtensionExtractors.rimuscans;
    const detail = await rimu.getDetail(encodeKey('/manga/solo-test'));
    assert.deepEqual(state.searched, ['solo test']);
    assert.equal(detail.author, 'Autrice');
    assert.equal(detail.synopsis, 'Résumé');
    assert.deepEqual(await rimu.getPages(detail.chapters[0].id), ['/api/extract/suwayomi/page/70/0']);
  });
});

test('an extension that hangs does not hold the others back', async () => {
  await withSuwayomi({ known: true, searched: [] }, async () => {
    const startedAt = Date.now();
    const results = await suwayomiExtractor.search('solo');
    assert.ok(Date.now() - startedAt < 4_000);
    assert.deepEqual(results.map(({ sourceId, id }) => [sourceId, id]), [['rimuscans', encodeKey('/manga/solo-test')]]);
  });
});
