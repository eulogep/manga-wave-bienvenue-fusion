import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSeriesReaderKey,
  inferFormatReaderDefaults,
  resolveEffectiveReaderMode,
} from '../src/domain/readerFormatPolicy.ts';
import {
  buildImageFilterCss,
  computeDoublePageTarget,
  getVisibleDoublePages,
  isLandscapeSpread,
} from '../src/domain/readerSpreadDetection.ts';
import {
  buildBookmarkReaderUrl,
  normalizeBookmarkNote,
  removeBookmarkFromList,
  upsertBookmarkList,
  type ChapterBookmark,
} from '../src/domain/chapterBookmarks.ts';

test('inferFormatReaderDefaults maps manhwa/manhua to webtoon and manga to RTL', () => {
  assert.deepEqual(inferFormatReaderDefaults('Manhwa'), { mode: 'webtoon', readingDirection: 'ltr' });
  assert.deepEqual(inferFormatReaderDefaults('manhua'), { mode: 'webtoon', readingDirection: 'ltr' });
  assert.deepEqual(inferFormatReaderDefaults('Manga'), { mode: 'manga_rtl', readingDirection: 'rtl' });
  assert.equal(inferFormatReaderDefaults(null), null);
});

test('resolveEffectiveReaderMode honors seriesOverride > autoFormat > global preferences', () => {
  const overridden = resolveEffectiveReaderMode({
    globalMode: 'single_page',
    globalDirection: 'rtl',
    autoFormatEnabled: true,
    mangaType: 'Manhwa',
    seriesOverride: { mode: 'double_page', readingDirection: 'rtl' },
  });
  assert.equal(overridden.origin, 'series_override');
  assert.equal(overridden.mode, 'double_page');

  const auto = resolveEffectiveReaderMode({
    globalMode: 'single_page',
    globalDirection: 'rtl',
    autoFormatEnabled: true,
    mangaType: 'Manhwa',
    seriesOverride: null,
  });
  assert.equal(auto.origin, 'auto_format');
  assert.equal(auto.mode, 'webtoon');

  const globalFallback = resolveEffectiveReaderMode({
    globalMode: 'vertical',
    globalDirection: 'ltr',
    autoFormatEnabled: false,
    mangaType: 'Manhwa',
    seriesOverride: null,
  });
  assert.equal(globalFallback.origin, 'global');
  assert.equal(globalFallback.mode, 'vertical');
});

test('buildSeriesReaderKey normalizes accented titles deterministically', () => {
  assert.equal(buildSeriesReaderKey('scantrad', 'solo', 'Solo Leveling: L’Éveil'), 'title:solo-leveling-l-eveil');
  assert.equal(buildSeriesReaderKey('mangadex', 'abc-123', null), 'mangadex:abc-123');
});

test('spread detection isolates landscape double-page spreads and steps cleanly', () => {
  const portrait = { naturalWidth: 900, naturalHeight: 1400 };
  const spread = { naturalWidth: 2000, naturalHeight: 1400 };
  const measurements = { 0: portrait, 1: spread, 2: portrait, 3: portrait };

  assert.equal(isLandscapeSpread(portrait), false);
  assert.equal(isLandscapeSpread(spread), true);

  // Page 0 cannot pair with Page 1 (spread)
  assert.deepEqual(getVisibleDoublePages(0, 4, measurements), [0]);
  // Page 1 (spread) is shown solo
  assert.deepEqual(getVisibleDoublePages(1, 4, measurements), [1]);
  // Pages 2 and 3 (both portrait) pair together
  assert.deepEqual(getVisibleDoublePages(2, 4, measurements), [2, 3]);

  assert.equal(computeDoublePageTarget(0, 4, 'next', measurements), 1);
  assert.equal(computeDoublePageTarget(1, 4, 'next', measurements), 2);
  assert.equal(computeDoublePageTarget(2, 4, 'previous', measurements), 1);
  assert.equal(computeDoublePageTarget(1, 4, 'previous', measurements), 0);
});

test('buildImageFilterCss applies brightness alone or combined with warmth sepia filter', () => {
  assert.equal(buildImageFilterCss({ brightness: 1, warmth: 0 }), 'brightness(1.00)');
  assert.equal(buildImageFilterCss({ brightness: 0.85, warmth: 0.6 }), 'brightness(0.85) sepia(0.27) saturate(0.91)');
});

test('chapter bookmarks upsert, deduplicate by page, remove, and build exact resume URLs', () => {
  const first: ChapterBookmark = {
    id: 'b1',
    seriesKey: 'title:one-piece',
    source: 'mangasorigines',
    mangaId: 'one-piece',
    mangaTitle: 'One Piece',
    chapterId: 'ch-1100',
    chapterNumber: '1100',
    language: 'fr',
    pageIndex: 12,
    note: normalizeBookmarkNote('  Double page incroyable  '),
    createdAt: '2026-11-24T06:00:00Z',
    updatedAt: '2026-11-24T06:00:00Z',
  };
  const updated: ChapterBookmark = {
    ...first,
    id: 'b2',
    note: 'Mise à jour',
    updatedAt: '2026-11-24T06:05:00Z',
  };
  const list = upsertBookmarkList(upsertBookmarkList([], first), updated);
  assert.equal(list.length, 1);
  assert.equal(list[0].note, 'Mise à jour');
  assert.equal(
    buildBookmarkReaderUrl(list[0]),
    '/read/mangasorigines/one-piece/ch-1100?lang=fr&page=12&title=One+Piece',
  );
  assert.equal(removeBookmarkFromList(list, 'b2').length, 0);
});
