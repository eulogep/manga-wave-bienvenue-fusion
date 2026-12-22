import assert from 'node:assert/strict';
import test from 'node:test';
import { composeIssue, currentIssueNumber, isPublicCover, latestCopies, issueDateLabel, issueStart, parseIssueNumber } from '../src/domain/kiosque.ts';
import { decodeWall, emptyWall, encodeWall, settle, starterWall, WALL_LIMIT, type WallItem } from '../src/domain/wall.ts';
import { SOUND_WORDS } from '../src/domain/soundWords.ts';
import type { SearchWork } from '../src/domain/canonicalSearch.ts';

const GENRES = ['Action', 'Romance', 'Horror', 'Fantasy', 'Comedy', 'Slice of Life'];
const work = (id: number, patch: Partial<SearchWork> = {}): SearchWork => ({
  id, title: `Titre ${id}`, aliases: [], author: null, genre: [GENRES[id % 6]], manga_type: 'manga', status: 'ongoing',
  cover_image: `https://exemple.test/${id}.jpg`, rating: null, views: 0, created_at: '2026-08-28T00:00:00Z', content_rating: null, ...patch,
});
const catalog = Array.from({ length: 60 }, (_, index) => work(index + 1));

test('a new issue comes out on Monday, not before', () => {
  assert.equal(currentIssueNumber(new Date(2026, 7, 31)), 1);
  assert.equal(currentIssueNumber(new Date(2026, 8, 6, 23, 59)), 1);
  assert.equal(currentIssueNumber(new Date(2026, 8, 7)), 2);
  assert.equal(currentIssueNumber(new Date(2020, 0, 1)), 1);
  assert.equal(issueStart(17).toISOString().slice(0, 10), '2026-12-21');
  assert.equal(issueDateLabel(new Date(Date.UTC(2027, 1, 1))), 'semaine du 1er février 2027');
});

test('only past and current issues can be opened', () => {
  assert.equal(parseIssueNumber('3', 17), 3);
  for (const value of [null, '', '0', '18', '-2', '3.5', 'abc', '1e1']) assert.equal(parseIssueNumber(value, 17), 17);
});

test('an issue tells one story per mood and is the same for everyone', () => {
  const issue = composeIssue(catalog, 4)!;
  assert.equal(new Set([issue.cover, ...issue.stories].map((story) => story.mood.key)).size, 6);
  assert.deepEqual(composeIssue([...catalog].reverse(), 4), issue);
});

test('a published issue ignores works added later', () => {
  const later = work(900, { genre: ['Action'], created_at: '2026-12-01T00:00:00Z' });
  assert.deepEqual(composeIssue([...catalog, later], 4), composeIssue(catalog, 4));
});

test('consecutive issues change both the paper and every story', () => {
  const [first, second] = [composeIssue(catalog, 4)!, composeIssue(catalog, 5)!];
  assert.notEqual(first.mood.key, second.mood.key);
  const ids = (issue: typeof first) => [issue.cover, ...issue.stories].map((story) => story.work.id);
  assert.equal(ids(first).some((id) => ids(second).includes(id)), false);
});

test('covers not fit for everyone never reach the kiosk', () => {
  for (const patch of [{ content_rating: 'erotica' }, { content_rating: 'suggestive' }, { genre: ['Action', 'Ecchi'] }, { cover_image: null }, { genre: [] }, { cover_image: 'https://sushiscan.fr/a.webp' }]) {
    assert.equal(isPublicCover(work(1, patch)), false);
  }
  assert.equal(composeIssue([work(1, { content_rating: 'erotica' })], 2), null);
  assert.equal(composeIssue([], 2), null);
});

test('a series imported several times appears once, in its latest copy', () => {
  const copies = [work(3, { title: 'Solo Swordmaster' }), work(9, { title: 'SOLO  Swordmaster' }), work(5, { title: 'Solo Swordmaster' }), work(4)];
  assert.deepEqual(latestCopies(copies).map(({ id }) => id).sort(), [4, 9]);
});

test('a wall survives the trip through its link', () => {
  const wall = { ...starterWall(catalog, 'portrait'), paper: 'frisson' as const, lights: false };
  const strip = (items: WallItem[]) => items.map(({ key: _key, ...item }) => item);
  const back = decodeWall(encodeWall(wall))!;
  assert.deepEqual(strip(back.items), strip(wall.items));
  assert.deepEqual([back.paper, back.format, back.lights], ['frisson', 'portrait', false]);
  assert.equal(encodeURIComponent(encodeWall(wall)), encodeWall(wall));
});

test('damaged or hostile links are cleaned, not trusted', () => {
  for (const value of [null, '', '2_nuit_paysage_1', '1_<b>_paysage_1', '1_nuit_carre_1', 'x'.repeat(5000)]) assert.equal(decodeWall(value), null);
  const wall = decodeWall('1_nuit_paysage_1~c5_9999_-50_9999_-9999~c0_1_1_1_1~sinconnu_1_1_1_1~cjavascript_1_1_1_1~c7_1_1')!;
  assert.equal(wall.items.length, 1);
  assert.deepEqual([wall.items[0].x, wall.items[0].y, wall.items[0].size, wall.items[0].tilt], [100, 0, 60, -45]);
  const many = `1_nuit_paysage_1${'~c1_1_1_100_1'.repeat(80)}`;
  assert.equal(decodeWall(many)!.items.length, WALL_LIMIT);
});

test('a full wall still fits in the accepted link length', () => {
  const items = Array.from({ length: WALL_LIMIT }, (_, index): WallItem => settle({ key: `k${index}`, kind: 'cover', id: 123456789, x: 100, y: 100, size: 60, tilt: -45 }));
  assert.equal(decodeWall(encodeWall({ ...emptyWall(), items }))!.items.length, WALL_LIMIT);
});

test('every sound word has its own key and a meaning', () => {
  assert.equal(new Set(SOUND_WORDS.map((word) => word.key)).size, SOUND_WORDS.length);
  assert.ok(SOUND_WORDS.every((word) => word.gloss && word.romaji && /^\w+$/.test(word.key)));
});
