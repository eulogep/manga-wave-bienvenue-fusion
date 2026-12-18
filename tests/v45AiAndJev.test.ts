import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMoodQuery, rankWorksByMood } from '../src/domain/moodSearch.ts';
import {
  buildAntiSpoilerRecapPrompt,
  buildDeterministicRecap,
  filterSpoilerSafeBookmarks,
} from '../src/domain/antiSpoilerRecap.ts';
import { summarizeJevTelemetry } from '../src/domain/jevTelemetry.ts';

test('parseMoodQuery extracts genres, status, format and ranks matching works', () => {
  const intent = parseMoodQuery('un seinen sombre psychologique terminé avec un anti-héros');
  assert.equal(intent.isNaturalLanguage, true);
  assert.equal(intent.status, 'completed');
  assert.ok(intent.genres.includes('Psychological'));

  const ranked = rankWorksByMood([
    { title: 'Monster', description: 'Un thriller sombre psychologique', genre: ['Psychological', 'Mystery'], status: 'completed', manga_type: 'manga' },
    { title: 'Happy Farm', description: 'Agriculture paisible', genre: ['Slice of Life'], status: 'ongoing', manga_type: 'manga' },
  ], 'un seinen sombre psychologique terminé');

  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].work.title, 'Monster');
});

test('antiSpoilerRecap strictly excludes bookmarks beyond lastReadChapter', () => {
  const bookmarks = [
    {
      id: '1', seriesKey: 'k', source: 'scantrad', mangaId: 'm', mangaTitle: 'Test',
      chapterId: 'c10', chapterNumber: '10', language: 'fr', pageIndex: 2,
      note: 'Arc initial', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: '2', seriesKey: 'k', source: 'scantrad', mangaId: 'm', mangaTitle: 'Test',
      chapterId: 'c99', chapterNumber: '99', language: 'fr', pageIndex: 5,
      note: 'GROS SPOILER FIN', createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z',
    },
  ];
  const safe = filterSpoilerSafeBookmarks(bookmarks, 25);
  assert.equal(safe.length, 1);
  assert.equal(safe[0].chapterNumber, '10');

  const recap = buildDeterministicRecap({
    mangaTitle: 'Test',
    synopsis: 'Un résumé propre.',
    lastReadChapter: 25,
    lastReadAt: '2026-11-01T00:00:00Z',
    bookmarks,
  }, new Date('2026-12-18T00:00:00Z'));
  assert.equal(recap.safeBookmarks.length, 1);
  assert.ok((recap.daysSinceLastRead ?? 0) >= 40);

  const prompt = buildAntiSpoilerRecapPrompt({
    mangaTitle: 'Test',
    synopsis: 'Résumé',
    lastReadChapter: 25,
    bookmarks,
  });
  assert.ok(!prompt.includes('GROS SPOILER FIN'));
});

test('summarizeJevTelemetry computes per-source metrics and enforces minimum sample threshold', () => {
  const summary = summarizeJevTelemetry([
    { sourceId: 'mangasorigines', operation: 'pages', language: 'fr', succeeded: true, latencyMs: 800 },
    { sourceId: 'mangasorigines', operation: 'pages', language: 'fr', succeeded: true, latencyMs: 1200 },
    { sourceId: 'scantrad', operation: 'fallback', language: 'fr', succeeded: false, fallbackFrom: 'mangasorigines', latencyMs: 2500 },
  ], 10);

  assert.equal(summary.totalSamples, 3);
  assert.equal(summary.readyForAutonomyEvaluation, false);
  assert.equal(summary.sources[0].sourceId, 'mangasorigines');
  assert.equal(summary.sources[0].successRate, 100);
  assert.equal(summary.sources[0].averageLatencyMs, 1000);
});
