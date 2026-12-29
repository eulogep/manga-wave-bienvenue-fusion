import assert from 'node:assert/strict';
import test from 'node:test';
import {
  READABLE_SITES,
  comickSourceApiExtractor,
  decodeComickApiId,
  encodeComickApiId,
  normalizeComickApiChaptersPayload,
  normalizeComickApiSearchPayload,
  resolveComickSourceApiBase,
} from '../dist/sources/comick-source-api.js';

test('resolveComickSourceApiBase defaults to live GooglyBlox endpoint and validates custom URLs', () => {
  assert.equal(resolveComickSourceApiBase({}), 'https://comick-source-api.notaspider.dev');
  assert.equal(
    resolveComickSourceApiBase({ COMICK_SOURCE_API_URL: 'http://localhost:3000/' }),
    'http://localhost:3000',
  );
  assert.throws(() => resolveComickSourceApiBase({ COMICK_SOURCE_API_URL: 'ftp://bad.example' }));
});

test('encodeComickApiId and decodeComickApiId round-trip metadata safely', () => {
  const id = encodeComickApiId({
    url: 'https://mangapark.io/title/75577-en-solo-leveling',
    source: 'mangapark',
    title: 'Solo Leveling',
    coverUrl: 'https://img.example/solo.jpg',
  });
  const decoded = decodeComickApiId(id);
  assert.equal(decoded.url, 'https://mangapark.io/title/75577-en-solo-leveling');
  assert.equal(decoded.source, 'mangapark');
  assert.equal(decoded.title, 'Solo Leveling');
  assert.equal(decodeComickApiId('https://comix.to/title/abc').url, 'https://comix.to/title/abc');
  assert.throws(() => decodeComickApiId('not-valid-base64-payload'));
});

test('normalizeComickApiSearchPayload handles flat arrays and grouped source maps', () => {
  const grouped = normalizeComickApiSearchPayload({
    results: {
      mangapark: [
        { title: 'One Piece', url: 'https://mangapark.io/title/one-piece', cover: 'https://img.example/op.jpg' },
      ],
      asurascan: [
        { title: 'Solo Leveling', url: 'https://asurascans.com/series/solo-leveling', rating: '4.9' },
        { title: 'Duplicate OP', url: 'https://mangapark.io/title/one-piece' },
      ],
    },
  });
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].title, 'One Piece');
  assert.equal(grouped[1].rating, 4.9);
  assert.equal(decodeComickApiId(grouped[0].id).source, 'mangapark');
});

test('normalizeComickApiChaptersPayload extracts chapter numbers and deduplicates URLs', () => {
  const chapters = normalizeComickApiChaptersPayload({
    chapters: [
      { title: 'Chapter 1105: Dawn', url: 'https://mangapark.io/title/op/ch-1105', date: '2026-12-01' },
      { chapter: '1104', title: 'Previous', url: 'https://mangapark.io/title/op/ch-1104', lang: 'fr' },
      { chapter: '1104', url: 'https://mangapark.io/title/op/ch-1104' },
    ],
  });
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].chapterNumber, '1105');
  assert.equal(chapters[1].chapterNumber, '1104');
  assert.equal(chapters[1].language, 'fr');
});

const withApi = async (answer, run) => {
  const original = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    return Response.json(await answer(body, String(url)));
  };
  try { await run(asked); } finally { globalThis.fetch = original; }
};

test('search asks each readable site and one failing site does not hide the others', async () => {
  await withApi((body) => {
    if (body.source === 'qi-scans') throw new Error('down');
    return { source: 'Name', results: [{ title: `One Piece ${body.source}`, url: `https://${body.source}.example/op` }] };
  }, async (asked) => {
    const results = await comickSourceApiExtractor.search('one piece partial', 1);
    assert.deepEqual(asked.map((body) => body.source).sort(), [...READABLE_SITES].sort());
    assert.equal(results.length, READABLE_SITES.length - 1);
    assert.equal(decodeComickApiId(results[0].id).source, READABLE_SITES[0]);
  });
});

test('search reports an outage when no site answers', async () => {
  await withApi(() => { throw new Error('down'); }, async () => {
    await assert.rejects(comickSourceApiExtractor.search('one piece outage', 1), /down/);
  });
});

test('chapters come latest first', async () => {
  await withApi(() => ({ chapters: [1, 2, 10].map((number) => ({ number, title: `Chapter ${number}`, url: `https://a.example/${number}` })) }), async () => {
    const detail = await comickSourceApiExtractor.getDetail(encodeComickApiId({ url: 'https://a.example/work', title: 'Work' }));
    assert.deepEqual(detail.chapters.map((chapter) => chapter.chapterNumber), ['10', '2', '1']);
  });
});

test('a worker still configured with "all" asks the readable sites instead', async () => {
  const realFetch = globalThis.fetch;
  const asked = [];
  process.env.COMICK_SOURCE_API_DEFAULT_SOURCE = 'all';
  globalThis.fetch = async (_url, init) => {
    asked.push(JSON.parse(init.body).source);
    return new Response(JSON.stringify({ results: [] }));
  };
  try {
    await comickSourceApiExtractor.search('worker configured with all');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.COMICK_SOURCE_API_DEFAULT_SOURCE;
  }
  assert.deepEqual(asked, [...READABLE_SITES]);
});
