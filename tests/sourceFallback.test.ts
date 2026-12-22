import assert from 'node:assert/strict';
import test from 'node:test';
import { chapterNumberFromId, collectAnswers, describeReaderFailure, shouldRetryPages, sourceTitleKey, titlesToSearch } from '../src/domain/sourceFallback.ts';
import { parseMangasKaiPages } from '../server/src/lib/mangaskai-payload.ts';

test('the same work is recognised however a site writes its title', () => {
  assert.equal(sourceTitleKey('Kagura Bachi Scan VF'), sourceTitleKey('Kagurabachi'));
  assert.equal(sourceTitleKey('Gachi Akuta'), sourceTitleKey('Gachiakuta'));
  assert.notEqual(sourceTitleKey('Solo Leveling: Ragnarok'), sourceTitleKey('Solo Leveling'));
  assert.notEqual(sourceTitleKey('Kagurabachi (Fan Colored)'), sourceTitleKey('Kagurabachi'));
  // Short titles keep their spaces: "No Va" and "Nova" may be two works.
  assert.notEqual(sourceTitleKey('No Va'), sourceTitleKey('Nova'));
});

test('at most two different Latin titles are searched', () => {
  assert.deepEqual(titlesToSearch(['Kagurabachi', 'Kagura Bachi Scan VF', 'カグラバチ', null, 'Kagura', 'Autre']), ['Kagurabachi', 'Kagura']);
});

test('a refusal or a timeout is not retried, a passing failure is retried once', () => {
  const failure = (message: string, status = 502) => Object.assign(new Error(message), { status });
  assert.equal(shouldRetryPages(0, failure('pages a dépassé 55s sur mangasorigines.')), false);
  assert.equal(shouldRetryPages(0, failure('Le fournisseur a répondu 404.')), false);
  assert.equal(shouldRetryPages(0, failure('La source est temporairement désactivée', 503)), false);
  assert.equal(shouldRetryPages(0, failure('Failed to fetch')), true);
  assert.equal(shouldRetryPages(1, failure('Failed to fetch')), false);
});

test('a source that never answers does not hold the others back', async () => {
  const never = new Promise<string>(() => undefined);
  const after = (ms: number, value: string) => new Promise<string>((resolve) => { setTimeout(() => resolve(value), ms); });
  const keepWaiting = () => null;
  assert.deepEqual(await collectAnswers([never, Promise.resolve('en')], 20, keepWaiting), ['en']);
  assert.deepEqual(await collectAnswers([after(10, 'a'), Promise.resolve('b'), Promise.reject(new Error('x')), Promise.resolve(null)], 5_000, keepWaiting), ['a', 'b']);
  assert.deepEqual(await collectAnswers([never, Promise.resolve('fr'), after(10, 'en')], 60_000, (answer) => (answer === 'fr' ? 60 : null)), ['fr', 'en']);
  assert.deepEqual(await collectAnswers([], 60_000, keepWaiting), []);
});

test('the chapter number is read from the address only when it is explicit', () => {
  assert.equal(chapterNumberFromId('https://mangaskai.com/manga/kagurabachi/chapitre-12-5/'), '12.5');
  assert.equal(chapterNumberFromId('/comics/nano-machine/chapter/5'), '5');
  assert.equal(chapterNumberFromId('kagura-bachi-1'), null);
  assert.equal(chapterNumberFromId('d65c0332-3764'), null);
});

test('the reader says what happens and what to do', () => {
  const input = { sourceName: 'MangasOrigines', chapterLabel: 'Chapitre 12', searching: false, fallbackName: null, alternativeCount: 0 };
  const none = describeReaderFailure(input);
  assert.match(none.title, /MangasOrigines ne répond pas/);
  assert.match(none.body, /^Le chapitre 12 n’existe sur aucune autre source.*réessayez plus tard/);
  assert.match(describeReaderFailure({ ...input, searching: true }).body, /cherchons/);
  assert.match(describeReaderFailure({ ...input, fallbackName: 'MangaRead' }).body, /MangaRead/);
  assert.match(describeReaderFailure({ ...input, alternativeCount: 2 }).body, /choisissez/);
});

test('Mangas Kaï pages are never taken from another chapter', () => {
  const html = `<script id="__NUXT_DATA__">${JSON.stringify([{ serie: 1, chapitre: 3, pages: 5 }, { slug: 2 }, 'solo', { slug: 4 }, 'chapitre-1', [6], { u: 7 }, '/p/1.webp'])}</script>`;
  assert.deepEqual(parseMangasKaiPages(html, 'solo', 'chapitre-1'), ['/p/1.webp']);
  assert.equal(parseMangasKaiPages(html, 'solo', 'chapitre-2'), null);
  assert.equal(parseMangasKaiPages('<html>', 'solo', 'chapitre-1'), null);
});
