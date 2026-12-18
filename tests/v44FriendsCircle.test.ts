import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateClubJoinCode,
  isClubNoteVisible,
  isReviewSpoilerLocked,
  normalizeReviewBody,
} from '../src/domain/friendsCircle.ts';

test('isReviewSpoilerLocked strictly masks spoilers beyond reader chapter', () => {
  assert.equal(isReviewSpoilerLocked({ hasSpoilers: false, upToChapter: 500 }, 1), false);
  assert.equal(isReviewSpoilerLocked({ hasSpoilers: true, upToChapter: 120 }, 80), true);
  assert.equal(isReviewSpoilerLocked({ hasSpoilers: true, upToChapter: 120 }, 120), false);
  assert.equal(isReviewSpoilerLocked({ hasSpoilers: true, upToChapter: 0 }, 50), true);
});

test('isClubNoteVisible reveals only reactions at or before the reader chapter', () => {
  assert.equal(isClubNoteVisible({ chapterNumber: 12 }, 15), true);
  assert.equal(isClubNoteVisible({ chapterNumber: 15 }, 15), true);
  assert.equal(isClubNoteVisible({ chapterNumber: 16 }, 15), false);
});

test('generateClubJoinCode and normalizeReviewBody format safely', () => {
  const code = generateClubJoinCode();
  assert.match(code, /^CLUB-[A-Z0-9]{6}$/);
  assert.equal(normalizeReviewBody('  Super arc !  '), 'Super arc !');
});
