import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatOfflineBytes,
  offlineChapterKey,
  selectChaptersForBatchDownload,
} from '../src/domain/offlineChapters.ts';

test('offlineChapterKey normalizes source casing and chapter ids', () => {
  assert.equal(offlineChapterKey('MangasOrigines', 'ch-42'), 'mangasorigines::ch-42');
});

test('formatOfflineBytes renders Ko and Mo cleanly in French', () => {
  assert.equal(formatOfflineBytes(0), '0 Ko');
  assert.equal(formatOfflineBytes(512 * 1024), '512 Ko');
  assert.equal(formatOfflineBytes(3.5 * 1024 * 1024), '3.5 Mo');
});

test('selectChaptersForBatchDownload picks next undownloaded chapters in ascending reading order', () => {
  // Source list is descending: Ch 5, 4, 3, 2, 1
  const chapters = [
    { id: 'c5', source: 'scantrad' },
    { id: 'c4', source: 'scantrad' },
    { id: 'c3', source: 'scantrad' },
    { id: 'c2', source: 'scantrad' },
    { id: 'c1', source: 'scantrad' },
  ];
  const downloaded = new Set([offlineChapterKey('scantrad', 'c2')]);
  const batch = selectChaptersForBatchDownload(chapters, downloaded, 3, 'c1');
  assert.deepEqual(batch.map((c) => c.id), ['c1', 'c3', 'c4']);
});
