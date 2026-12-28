import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isRetiredSource } from '../src/domain/retiredSources.ts';
import { presentSourceHealthList, type RawSourceHealth } from '../src/domain/sourceHealthPresentation.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const health = (sourceId: string) => ({ sourceId, circuit: 'closed', score: 100, requestCount: 1, successCount: 1, failureCount: 0, consecutiveFailures: 0, averageLatencyMs: 1, lastSuccessAt: null, lastFailureAt: null, lastError: null, retryAt: null }) as RawSourceHealth;

test('OriginManga is retired, its neighbours are not', () => {
  assert.equal(isRetiredSource('originmanga'), true);
  assert.equal(isRetiredSource('mangasorigines'), false);
  assert.deepEqual(presentSourceHealthList([health('originmanga'), health('scanvf')]).map(({ sourceId }) => sourceId), ['scanvf']);
});

test('neither the home page nor the catalogue sync asks a retired source', () => {
  assert.doesNotMatch(read('supabase/functions/source-sync/index.ts'), /"originmanga"/);
  const home = read('src/hooks/useOriginManga.ts').split('usePopularFrenchManga')[1].split('export function')[0];
  assert.doesNotMatch(home, /OriginManga\(/);
});
