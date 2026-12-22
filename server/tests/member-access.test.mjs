import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMemberAccess } from '../dist/lib/member-access.js';

const config = { supabaseUrl: 'https://db.test/', publishableKey: 'key' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function fakeSupabase({ user = json({ id: 'user-1' }), access = json([]) } = {}) {
  const calls = [];
  const request = async (url, init) => {
    calls.push({ url: new URL(url), headers: init.headers });
    return url.includes('/auth/v1/user') ? user : access;
  };
  return { calls, request };
}

test('an active member is let in, checked on their own row only', async () => {
  const { calls, request } = fakeSupabase({ access: json([{ user_id: 'user-1' }]) });
  assert.equal(await checkMemberAccess('Bearer token', config, request), 'granted');
  const { url, headers } = calls[1];
  assert.equal(url.pathname, '/rest/v1/member_access');
  assert.equal(url.searchParams.get('user_id'), 'eq.user-1');
  assert.equal(url.searchParams.get('status'), 'eq.active');
  assert.equal(headers.Authorization, 'Bearer token');
});

test('a signed-in account that is revoked or was never invited is refused', async () => {
  assert.equal(await checkMemberAccess('Bearer token', config, fakeSupabase().request), 'not-member');
});

test('missing or rejected sessions are refused', async () => {
  const none = fakeSupabase();
  assert.equal(await checkMemberAccess('', config, none.request), 'unauthenticated');
  assert.equal(none.calls.length, 0);
  const rejected = fakeSupabase({ user: json({}, 401) });
  assert.equal(await checkMemberAccess('Bearer old', config, rejected.request), 'unauthenticated');
});

test('nobody is let in when membership cannot be checked', async () => {
  const missingTable = fakeSupabase({ access: json({}, 404) });
  assert.equal(await checkMemberAccess('Bearer token', config, missingTable.request), 'unavailable');
  assert.equal(await checkMemberAccess('Bearer token', {}, missingTable.request), 'unavailable');
  assert.equal(await checkMemberAccess('Bearer token', config, async () => { throw new Error('down'); }), 'unavailable');
});
