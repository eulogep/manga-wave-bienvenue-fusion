import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findCatalogWorkForJikan,
  formatJikanPersonName,
  jikanRequestDelay,
  normalizeJikanManga,
  normalizeJikanRecommendations,
  parseJikanStatus,
  pickJikanMatch,
  type JikanMangaRaw,
} from '../src/domain/jikan.ts';

const raw = (patch: Partial<JikanMangaRaw> & { mal_id: number }): JikanMangaRaw => ({
  title: 'One Piece',
  type: 'Manga',
  status: 'Publishing',
  members: 100,
  ...patch,
});

test('a Jikan v4 manga is normalised to the fields the site shows', () => {
  const manga = normalizeJikanManga(raw({
    mal_id: 13,
    url: 'https://myanimelist.net/manga/13/One_Piece',
    images: { jpg: { image_url: 'small.jpg', large_image_url: 'large.jpg' } },
    title_english: 'One Piece',
    title_japanese: 'ONE PIECE',
    title_synonyms: ['OP'],
    published: { from: '1997-07-22T00:00:00+00:00', to: null, string: 'Jul 22, 1997 to ?' },
    score: 9.22, scored_by: 400000, rank: 3, popularity: 4, favorites: 120000,
    synopsis: 'Gol D. Roger...\n\n[Written by MAL Rewrite]',
    authors: [{ name: 'Oda, Eiichiro' }],
    serializations: [{ name: 'Shounen Jump (Weekly)' }],
    genres: [{ name: 'Action' }], themes: [{ name: 'Pirates' }], demographics: [{ name: 'Shounen' }],
  }));
  assert.equal(manga.malId, 13);
  assert.equal(manga.coverUrl, 'large.jpg');
  assert.equal(manga.status, 'publishing');
  assert.equal(manga.year, 1997);
  assert.equal(manga.synopsis, 'Gol D. Roger...');
  assert.deepEqual(manga.authors, ['Eiichiro Oda']);
  assert.deepEqual(manga.genres, ['Action', 'Pirates']);
  assert.deepEqual(manga.allTitles, ['One Piece', 'ONE PIECE', 'OP']);
});

test('missing numbers stay null instead of becoming zero', () => {
  const manga = normalizeJikanManga({ mal_id: 1, title: 'X', score: null, chapters: null });
  assert.equal(manga.score, null);
  assert.equal(manga.chapters, null);
  assert.equal(manga.url, 'https://myanimelist.net/manga/1');
});

test('MAL statuses map to the site statuses', () => {
  assert.equal(parseJikanStatus('Finished'), 'finished');
  assert.equal(parseJikanStatus('On Hiatus'), 'hiatus');
  assert.equal(parseJikanStatus('Not yet published'), 'upcoming');
  assert.equal(parseJikanStatus(undefined), 'unknown');
  assert.equal(formatJikanPersonName('ONE'), 'ONE');
});

test('only an exact title match is accepted, preferring the comic over the novel', () => {
  const candidates = [
    normalizeJikanManga(raw({ mal_id: 1, title: 'Solo Leveling', type: 'Light Novel', members: 900 })),
    normalizeJikanManga(raw({ mal_id: 2, title: 'Na Honjaman Level Up', title_english: 'Solo Leveling', type: 'Manhwa', members: 500 })),
    normalizeJikanManga(raw({ mal_id: 3, title: 'Solo Leveling: Ragnarok', type: 'Manhwa', members: 5000 })),
  ];
  assert.equal(pickJikanMatch(['Solo Leveling'], candidates)?.malId, 2);
  assert.equal(pickJikanMatch(['solo-leveling!'], candidates)?.malId, 2);
  assert.equal(pickJikanMatch(['Solo'], candidates), null);
  assert.equal(pickJikanMatch([], candidates), null);
});

test('recommendations are de-duplicated and sorted by votes', () => {
  const recs = normalizeJikanRecommendations([
    { entry: { mal_id: 1, title: 'A' }, votes: 2 },
    { entry: { mal_id: 2, title: 'B' }, votes: 9 },
    { entry: { mal_id: 1, title: 'A' }, votes: 2 },
    { entry: { mal_id: 3 }, votes: 50 },
  ]);
  assert.deepEqual(recs.map((rec) => rec.malId), [2, 1]);
});

test('MAL entries link to the catalogue work by title or alias', () => {
  const catalog = [
    { id: 10, title: 'Ore dake Level Up na Ken', aliases: ['Solo Leveling'] },
    { id: 11, title: 'Berserk', aliases: [] },
  ];
  assert.equal(findCatalogWorkForJikan(['Na Honjaman Level Up', 'Solo Leveling'], catalog)?.id, 10);
  assert.equal(findCatalogWorkForJikan(['BERSERK'], catalog)?.id, 11);
  assert.equal(findCatalogWorkForJikan(['Vagabond'], catalog), null);
});

test('the request delay keeps under 3 per second and 60 per minute', () => {
  assert.equal(jikanRequestDelay([], 10_000), 0);
  assert.equal(jikanRequestDelay([9_500, 9_600], 10_000), 0);
  // Three in the last second: wait until the oldest of them is a second old.
  assert.equal(jikanRequestDelay([9_500, 9_600, 9_700], 10_000), 500);
  // Sixty in the last minute, spread out: wait for the oldest to leave the window.
  const minute = Array.from({ length: 60 }, (_, i) => 1_000 + i * 900);
  assert.equal(jikanRequestDelay(minute, 60_000), 1_000);
});
