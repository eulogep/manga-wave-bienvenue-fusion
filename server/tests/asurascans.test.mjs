import assert from 'node:assert/strict';
import test from 'node:test';
import { asuraScansExtractor } from '../dist/sources/asurascans.js';

// AsuraScans ends every address with a code that is the same for all series and changes weekly.
const THIS_WEEK = '6e0e08db';
const LAST_WEEK = 'a2cee785';

function serve(html) {
  const requested = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => { requested.push(String(url)); return new Response(html); };
  return { requested, restore: () => { globalThis.fetch = original; } };
}

test('a series keeps the same identity when the weekly code changes', async () => {
  const ids = [];
  for (const code of [LAST_WEEK, THIS_WEEK]) {
    const site = serve(`<a href="/comics/nano-machine-${code}"><img src="/c.webp" alt="Nano Machine"></a>`);
    try { ids.push((await asuraScansExtractor.getPopular())[0].id); } finally { site.restore(); }
  }
  assert.deepEqual(ids, ['nano-machine', 'nano-machine']);
});

test('chapters are found and keep their identity whatever code the saved address has', async () => {
  const site = serve(`<h1>Nano Machine</h1>
    <a href="/comics/nano-machine-${THIS_WEEK}/chapter/1">1</a>
    <a href="/comics/nano-machine-${THIS_WEEK}/chapter/2">2</a>
    <a href="/comics/nano-machine-returns-${THIS_WEEK}/chapter/9">another series</a>`);
  try {
    for (const saved of ['nano-machine', `nano-machine-${LAST_WEEK}`, `nano-machine-${THIS_WEEK}`]) {
      const detail = await asuraScansExtractor.getDetail(saved);
      assert.equal(detail.id, 'nano-machine');
      assert.deepEqual(detail.chapters.map(({ id }) => id), ['/comics/nano-machine/chapter/1', '/comics/nano-machine/chapter/2']);
    }
    assert.ok(site.requested.every((url) => url === 'https://asurascans.com/comics/nano-machine'));
  } finally { site.restore(); }
});

test('a site is never given as the author: it would hide that two entries are the same work', async () => {
  const site = serve(`<h1>Nano Machine</h1><a href="/comics/nano-machine-${THIS_WEEK}"><img src="/c.webp" alt="Nano Machine"></a>`);
  try {
    assert.equal((await asuraScansExtractor.getPopular())[0].author, null);
    assert.equal((await asuraScansExtractor.getDetail('nano-machine')).author, null);
  } finally { site.restore(); }
});
