import assert from 'node:assert/strict';
import test from 'node:test';
import { SourceManager } from '../dist/lib/source-manager.js';

test('a missing work never switches its whole source off', async () => {
  const manager = new SourceManager();
  const fail = (status) => manager.execute('s', 'detail', async () => { throw Object.assign(new Error(String(status)), { status }); });
  for (let i = 0; i < 5; i += 1) await assert.rejects(fail(404), /404/);
  for (let i = 0; i < 3; i += 1) await assert.rejects(fail(500), /500/);
  await assert.rejects(fail(500), /temporairement désactivée/);
});
