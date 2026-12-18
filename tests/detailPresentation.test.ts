import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanSynopsis, contentRatingLabel, parseSourceDate, readableAliases } from '../src/domain/detailPresentation.ts';

test('synopsis keeps the story and drops Markdown, raw links and appended notes', () => {
  const raw = 'Luffy sets out on his **adventure**.\n\nRead it at [the official site,](https://www.viz.com/x) now.\n\n---\n**Note:** takedown notice';
  assert.equal(cleanSynopsis(raw), 'Luffy sets out on his adventure.\n\nRead it at the official site, now.');
  assert.equal(cleanSynopsis(null), '');
});

test('aliases keep Latin, Japanese and Korean titles, at most four, without duplicates', () => {
  assert.deepEqual(readableAliases(['Уан Пис', 'وان پیس', 'Budak Getah', 'ワンピース', 'budak getah', '원피스', 'One Piece FR', 'Extra']), ['Budak Getah', 'ワンピース', '원피스', 'One Piece FR']);
});

test('content ratings read in French', () => {
  assert.equal(contentRatingLabel('suggestive'), 'Suggestif');
  assert.equal(contentRatingLabel('safe'), 'Tout public');
  assert.equal(contentRatingLabel(null), null);
});

test('source dates parse in both French orders and ISO', () => {
  assert.deepEqual(parseSourceDate('décembre 17, 2026'), new Date(2026, 11, 17));
  assert.deepEqual(parseSourceDate('17 décembre 2026'), new Date(2026, 11, 17));
  assert.equal(parseSourceDate('2026-12-17T10:00:00Z')?.toISOString(), '2026-12-17T10:00:00.000Z');
  assert.equal(parseSourceDate('hier'), null);
});
