import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// @ts-expect-error plain script without types
import { checkSource, checkTwice, report } from '../scripts/check-sources.mjs';

const answers = (map: Record<string, unknown>) => async (path: string) => {
  const key = Object.keys(map).find((prefix) => path.startsWith(prefix));
  if (!key) throw new Error(`inattendu : ${path}`);
  return map[key];
};
const alive = {
  'search/x': { results: [{ id: 'vide', title: 'Vide' }, { id: 'https://site/a', title: 'Série' }] },
  'detail/x/vide': { manga: { chapters: [] } },
  'detail/x/https%3A%2F%2Fsite%2Fa': { manga: { chapters: [{ id: 'c/1', chapterNumber: '1' }] } },
  'pages/x/c%2F1': { images: ['a', 'b'] },
};

test('a source is alive when one of its first results opens a chapter', async () => {
  assert.equal(await checkSource('x', 'titre', answers(alive)), 'Série, chapitre 1 : 2 pages');
});

test('an empty search or an empty chapter is a failure', async () => {
  await assert.rejects(checkSource('x', 'titre', answers({ 'search/x': { results: [] } })), /aucun résultat/);
  await assert.rejects(checkSource('x', 'titre', answers({ ...alive, 'pages/x/c%2F1': { images: [] } })), /aucune page/);
});

test('one passing failure is retried, a lasting one is reported', async () => {
  let calls = 0;
  const flaky = async (path: string) => { if (calls++ === 0) throw new Error('coupure'); return answers(alive)(path); };
  assert.equal((await checkTwice('x', 'titre', flaky, 0)).ok, true);
  const down = await checkTwice('x', 'titre', async () => { throw new Error('403'); }, 0);
  assert.deepEqual(down, { id: 'x', ok: false, detail: '403' });
  assert.match(report([down], []), /\| x \| \*\*EN PANNE\*\* \| 403 \|/);
});

test('no workflow reads secrets in a condition: GitHub rejects the whole file', () => {
  const folder = new URL('../.github/workflows/', import.meta.url);
  for (const file of fs.readdirSync(folder)) {
    assert.doesNotMatch(fs.readFileSync(new URL(file, folder), 'utf8'), /^\s*(- )?if:.*\bsecrets\./m, file);
  }
});
