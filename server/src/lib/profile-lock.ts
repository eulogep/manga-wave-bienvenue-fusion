import { readlink, rm } from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';

const LOCK_FILES = ['SingletonLock', 'SingletonCookie', 'SingletonSocket'];

/**
 * Chromium marks a profile in use with a link named "<host>-<pid>". Rebuilding the container gives
 * it a new host name while the profile stays in its volume, so Chromium takes the old mark for
 * another computer and refuses to start. Only marks left by another host are removed: Chromium
 * itself handles those of the current one.
 */
export async function releaseForeignProfileLock(userDataDir: string, host = hostname()): Promise<boolean> {
  let owner: string;
  try {
    owner = await readlink(path.join(userDataDir, 'SingletonLock'));
  } catch {
    return false;
  }
  if (owner.replace(/-\d+$/, '') === host) return false;
  await Promise.all(LOCK_FILES.map((file) => rm(path.join(userDataDir, file), { force: true })));
  return true;
}
