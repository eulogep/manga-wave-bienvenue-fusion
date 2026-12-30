import assert from 'node:assert/strict';
import { lstat, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { releaseForeignProfileLock } from '../dist/lib/profile-lock.js';

const exists = (file) => lstat(file).then(() => true, () => false);

async function profile(t, owner) {
  const dir = await mkdtemp(path.join(tmpdir(), 'scantrad-profile-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(path.join(dir, 'Cookies'), 'session');
  if (owner) {
    await symlink(owner, path.join(dir, 'SingletonLock'));
    await symlink('123', path.join(dir, 'SingletonCookie'));
    await symlink('/tmp/gone/SingletonSocket', path.join(dir, 'SingletonSocket'));
  }
  return dir;
}

test('a lock left by a rebuilt container is removed and the session kept', async (t) => {
  const dir = await profile(t, '5997f62f0144-2555');
  assert.equal(await releaseForeignProfileLock(dir, 'a1b2c3d4e5f6'), true);
  for (const file of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
    assert.equal(await exists(path.join(dir, file)), false, file);
  }
  assert.equal(await exists(path.join(dir, 'Cookies')), true);
});

test('a lock held by this host is left to Chromium', async (t) => {
  const dir = await profile(t, 'my-host-2555');
  assert.equal(await releaseForeignProfileLock(dir, 'my-host'), false);
  assert.equal(await exists(path.join(dir, 'SingletonLock')), true);
});

test('a profile without a lock, or not created yet, is left alone', async (t) => {
  const dir = await profile(t);
  assert.equal(await releaseForeignProfileLock(dir, 'my-host'), false);
  assert.equal(await releaseForeignProfileLock(path.join(dir, 'absent'), 'my-host'), false);
});
