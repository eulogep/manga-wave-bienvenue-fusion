import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isOfficialWebtoonUrl,
  latestWebtoonEpisodes,
  normalizeWebtoonTitle,
  pickOfficialWebtoonMatch,
} from '../src/domain/officialWebtoon.ts';

const hit = (title: string, url = 'https://www.webtoons.com/en/fantasy/tower-of-god/list?title_no=95') => ({ id: '95', title, url });

test('only https webtoons.com links count as official', () => {
  assert.equal(isOfficialWebtoonUrl('https://www.webtoons.com/en/x/list?title_no=1'), true);
  assert.equal(isOfficialWebtoonUrl('http://www.webtoons.com/en/x'), false);
  assert.equal(isOfficialWebtoonUrl('https://asurascans.com/series/x'), false);
  assert.equal(isOfficialWebtoonUrl('https://webtoons.com.evil.example/x'), false);
  assert.equal(isOfficialWebtoonUrl(undefined), false);
});

test('titles are compared after normalisation', () => {
  assert.equal(normalizeWebtoonTitle('  Tower of God! '), 'tower of god');
  assert.equal(normalizeWebtoonTitle('Lore Olympus'), normalizeWebtoonTitle('LORE-OLYMPUS'));
  assert.equal(normalizeWebtoonTitle('Pokémon'), 'pokemon');
});

test('a match needs the exact title or an alias', () => {
  const hits = [hit('Tower of God: Side Story'), hit('Tower of God')];
  assert.equal(pickOfficialWebtoonMatch(['Tower of God'], hits)?.title, 'Tower of God');
  assert.equal(pickOfficialWebtoonMatch(['Kami no Tou', 'Tower of God'], hits)?.title, 'Tower of God');
  assert.equal(pickOfficialWebtoonMatch(['Tower'], hits), null);
  assert.equal(pickOfficialWebtoonMatch([], hits), null);
});

test('a hit that is not on webtoons.com is never picked', () => {
  assert.equal(pickOfficialWebtoonMatch(['Tower of God'], [hit('Tower of God', 'https://mangago.zone/x')]), null);
});

test('episodes come newest first, filtered and capped', () => {
  const episodes = [1, 3, 2, 4].map((number) => ({ id: `${number}`, number, url: `https://www.webtoons.com/ep/${number}` }));
  episodes.push({ id: 'x', number: 9, url: 'https://scan.example/9' });
  assert.deepEqual(latestWebtoonEpisodes(episodes, 3).map((e) => e.number), [4, 3, 2]);
});
