import assert from 'node:assert/strict';
import test from 'node:test';
import { moodForGenres, pickVariedMoods, synopsisHook, typeGloss } from '../src/domain/mangaMood.ts';

const item = (id: number, ...genre: string[]) => ({ work: { id, genre } });

test('the first known genre leads, horror always wins, unknown genres stay neutral', () => {
  assert.equal(moodForGenres(['Manhwa', 'Romance', 'Action']).key, 'coeur');
  assert.equal(moodForGenres(['Comedy', 'Horror']).key, 'frisson');
  assert.equal(moodForGenres([]).key, 'merveille');
  assert.equal(moodForGenres(null).key, 'merveille');
});

test('varied picks keep the lead, alternate moods and never drop or duplicate works', () => {
  const rows = [item(1, 'Action'), item(2, 'Action'), item(3, 'Action'), item(4, 'Romance'), item(5, 'Horror')];
  assert.deepEqual(pickVariedMoods(rows, 5).map((row) => row.work.id), [1, 4, 5, 2, 3]);
  assert.deepEqual(pickVariedMoods(rows, 2).map((row) => row.work.id), [1, 4]);
  assert.deepEqual(pickVariedMoods([], 7), []);
  assert.deepEqual(rows.map((row) => row.work.id), [1, 2, 3, 4, 5]);
});

test('the synopsis hook is clean, cut on a word and labelled with its language', () => {
  assert.equal(synopsisHook(null), null);
  assert.equal(synopsisHook('Court.'), null);
  const french = synopsisHook('Dans une ville où la nuit est sans fin, une jeune fille découvre la carte des étoiles.');
  assert.equal(french?.lang, 'fr');
  const long = synopsisHook(`**The** hero of the story is <b>lost</b> in the woods. ${'And the night falls again '.repeat(20)}`, 80);
  assert.equal(long?.lang, 'en');
  assert.ok(long!.text.length <= 81 && long!.text.endsWith('…') && !/[<*]/.test(long!.text));
});

test('formats are explained to newcomers', () => {
  assert.equal(typeGloss('manhwa'), 'Manhwa (BD coréenne)');
  assert.equal(typeGloss(null), null);
});
