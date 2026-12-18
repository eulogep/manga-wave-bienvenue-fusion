import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateReadingQuests } from '../src/domain/readingQuests.ts';
import { formatRelativeFrenchDate } from '../src/domain/relativeTime.ts';

test('evaluateReadingQuests computes progress, XP and reader ranks accurately', () => {
  const starter = evaluateReadingQuests({
    chaptersThisWeek: 2,
    currentStreak: 1,
    seriesCount: 1,
    finishedChapters: 2,
    favoritesCount: 0,
    bookmarksCount: 0,
  });
  assert.equal(starter.rank.totalXp, 0);
  assert.equal(starter.rank.level, 1);
  assert.equal(starter.rank.rankTitle, 'Lecteur Novice');

  const active = evaluateReadingQuests({
    chaptersThisWeek: 6,
    currentStreak: 4,
    seriesCount: 5,
    finishedChapters: 30,
    favoritesCount: 5,
    bookmarksCount: 2,
  });
  assert.equal(active.rank.completedCount, active.rank.totalCount);
  assert.equal(active.rank.totalXp, 305);
  assert.equal(active.rank.rankTitle, 'Légende Manga Wave');
  assert.equal(active.rank.levelProgressPercent, 100);
});

test('formatRelativeFrenchDate produces compact French relative labels', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  assert.equal(formatRelativeFrenchDate('2026-12-18T11:58:00Z', now), 'à l’instant');
  assert.equal(formatRelativeFrenchDate('2026-12-18T09:00:00Z', now), 'il y a 3 h');
  assert.equal(formatRelativeFrenchDate('2026-12-15T12:00:00Z', now), 'il y a 3 j');
  assert.equal(formatRelativeFrenchDate('2026-11-27T12:00:00Z', now), 'il y a 3 sem.');
  assert.equal(formatRelativeFrenchDate(null, now), null);
});
