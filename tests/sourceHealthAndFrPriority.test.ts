import assert from 'node:assert/strict';
import test from 'node:test';
import { rankSources, type SourceResolutionCandidate } from '../src/domain/sourceResolution.ts';
import { classifySourceHealth, presentSourceHealthList } from '../src/domain/sourceHealthPresentation.ts';

const now = new Date('2026-11-23T12:00:00.000Z');
const base: SourceResolutionCandidate = {
  sourceId: 'base',
  available: true,
  circuit: 'closed',
  language: 'fr',
  preferredLanguage: 'fr',
  averageLatencyMs: 500,
  requestCount: 10,
  failureCount: 0,
  chapterCount: 50,
  maximumChapterCount: 100,
  imageQualityScore: 80,
  lastSuccessfulRequest: '2026-11-23T11:00:00.000Z',
};

test('strictPreferredLanguageFirst ranks healthy FR sources ahead of faster/higher-coverage EN sources', () => {
  const ranked = rankSources([
    {
      ...base,
      sourceId: 'mangakatana',
      language: 'en',
      averageLatencyMs: 120,
      chapterCount: 100,
      imageQualityScore: 100,
    },
    {
      ...base,
      sourceId: 'mangasorigines',
      language: 'fr',
      averageLatencyMs: 1_800,
      chapterCount: 60,
      imageQualityScore: 70,
    },
    {
      ...base,
      sourceId: 'mangadex',
      language: 'multi',
      averageLatencyMs: 250,
      chapterCount: 95,
    },
  ], now, { strictPreferredLanguageFirst: true });

  assert.deepEqual(
    ranked.map((item) => item.sourceId),
    ['mangasorigines', 'mangadex', 'mangakatana'],
  );
});

test('strictPreferredLanguageFirst falls back to EN when FR sources are unavailable or open-circuit', () => {
  const ranked = rankSources([
    { ...base, sourceId: 'scantrad', language: 'fr', circuit: 'open' },
    { ...base, sourceId: 'mangapill', language: 'en' },
  ], now, { strictPreferredLanguageFirst: true });

  assert.equal(ranked[0].sourceId, 'mangapill');
  assert.equal(ranked[0].eligible, true);
  assert.equal(ranked[1].eligible, false);
});

test('presentSourceHealthList groups FR first, then MULTI, then EN and classifies circuits cleanly', () => {
  const presented = presentSourceHealthList([
    {
      sourceId: 'mangakatana',
      circuit: 'closed',
      score: 98,
      requestCount: 5,
      successCount: 5,
      failureCount: 0,
      consecutiveFailures: 0,
      averageLatencyMs: 200,
      lastSuccessAt: '2026-11-23T11:00:00Z',
      lastFailureAt: null,
      lastError: null,
      retryAt: null,
    },
    {
      sourceId: 'scantrad',
      circuit: 'open',
      score: 0,
      requestCount: 3,
      successCount: 0,
      failureCount: 3,
      consecutiveFailures: 3,
      averageLatencyMs: 1200,
      lastSuccessAt: null,
      lastFailureAt: '2026-11-23T11:30:00Z',
      lastError: 'HTTP 403',
      retryAt: '2026-11-23T11:31:00Z',
    },
    {
      sourceId: 'mangasorigines',
      circuit: 'closed',
      score: 92,
      requestCount: 0,
      successCount: 0,
      failureCount: 0,
      consecutiveFailures: 0,
      averageLatencyMs: 0,
      lastSuccessAt: null,
      lastFailureAt: null,
      lastError: null,
      retryAt: null,
    },
  ]);

  assert.deepEqual(presented.map((s) => s.sourceId), ['mangasorigines', 'scantrad', 'mangakatana']);
  assert.equal(classifySourceHealth(presented[0]).status, 'idle');
  assert.equal(classifySourceHealth(presented[1]).status, 'blocked');
  assert.equal(classifySourceHealth(presented[2]).status, 'healthy');
  assert.equal(presented[2].successRatePercent, 100);
});
