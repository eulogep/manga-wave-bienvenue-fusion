import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInviteShareUrl,
  evaluateSignupInviteGate,
  generateInviteCode,
  isValidInviteCodeFormat,
  normalizeInviteCode,
  validateInviteRecord,
} from '../src/domain/inviteAccess.ts';

test('normalizeInviteCode and format validation accept standard codes and reject malformed input', () => {
  assert.equal(normalizeInviteCode('  wave-ab12-cd34  '), 'WAVE-AB12-CD34');
  assert.equal(isValidInviteCodeFormat('WAVE-AB12-CD34'), true);
  assert.equal(isValidInviteCodeFormat('short'), false);
  assert.equal(isValidInviteCodeFormat('WAVE_INVALID!'), false);
});

test('generateInviteCode produces valid formatted codes', () => {
  const code = generateInviteCode('WAVE');
  assert.ok(code.startsWith('WAVE-'));
  assert.equal(isValidInviteCodeFormat(code), true);
});

test('validateInviteRecord enforces revocation, expiry, max uses and optional email lock', () => {
  const now = new Date('2026-11-23T20:00:00Z');
  const base = {
    allowed_email: 'ami@example.com',
    max_uses: 1,
    uses_count: 0,
    expires_at: '2026-12-01T00:00:00Z',
    revoked_at: null,
  };

  assert.deepEqual(validateInviteRecord(base, 'AMI@example.com', now), { valid: true });
  assert.deepEqual(validateInviteRecord(base, 'other@example.com', now), { valid: false, reason: 'email_mismatch' });
  assert.deepEqual(validateInviteRecord({ ...base, uses_count: 1 }, 'ami@example.com', now), { valid: false, reason: 'exhausted' });
  assert.deepEqual(validateInviteRecord({ ...base, revoked_at: '2026-11-20T00:00:00Z' }, 'ami@example.com', now), { valid: false, reason: 'revoked' });
  assert.deepEqual(validateInviteRecord({ ...base, expires_at: '2026-11-22T00:00:00Z' }, 'ami@example.com', now), { valid: false, reason: 'expired' });
});

test('evaluateSignupInviteGate allows open signup when disabled and requires valid code when enabled', () => {
  assert.deepEqual(evaluateSignupInviteGate({ inviteOnlyEnabled: false, inviteCode: '' }), { valid: true });
  assert.deepEqual(evaluateSignupInviteGate({ inviteOnlyEnabled: true, inviteCode: '' }), { valid: false, reason: 'missing_code' });
  assert.deepEqual(evaluateSignupInviteGate({ inviteOnlyEnabled: true, inviteCode: 'bad' }), { valid: false, reason: 'invalid_format' });
  assert.deepEqual(evaluateSignupInviteGate({ inviteOnlyEnabled: true, inviteCode: 'wave-abcd-2345' }), { valid: true });
});

test('buildInviteShareUrl produces a 1-click signup link', () => {
  assert.equal(
    buildInviteShareUrl('https://manga-wave-bienvenue-fusion.vercel.app', 'wave-abcd-2345'),
    'https://manga-wave-bienvenue-fusion.vercel.app/auth?mode=signup&invite=WAVE-ABCD-2345',
  );
});
