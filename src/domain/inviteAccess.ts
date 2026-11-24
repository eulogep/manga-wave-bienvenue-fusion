export type InviteCodeRecord = {
  id: string;
  code: string;
  allowed_email: string | null;
  max_uses: number;
  uses_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  note: string | null;
  created_at: string;
};

export type InviteValidationResult =
  | { valid: true }
  | { valid: false; reason: 'missing_code' | 'invalid_format' | 'revoked' | 'expired' | 'exhausted' | 'email_mismatch' };

const INVITE_CODE_PATTERN = /^[A-Z0-9]{3,10}(?:-[A-Z0-9]{3,10}){1,3}$/;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeInviteCode(raw: string | null | undefined): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidInviteCodeFormat(raw: string | null | undefined): boolean {
  const normalized = normalizeInviteCode(raw);
  return INVITE_CODE_PATTERN.test(normalized);
}

export function generateInviteCode(prefix = 'WAVE'): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'WAVE';
  const segment = (length: number) => {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => ALPHABET[value % ALPHABET.length]).join('');
  };
  return `${cleanPrefix}-${segment(4)}-${segment(4)}`;
}

export function validateInviteRecord(
  invite: Pick<InviteCodeRecord, 'allowed_email' | 'max_uses' | 'uses_count' | 'expires_at' | 'revoked_at'>,
  email?: string | null,
  now = new Date(),
): InviteValidationResult {
  if (invite.revoked_at) return { valid: false, reason: 'revoked' };
  if (invite.expires_at && new Date(invite.expires_at).getTime() <= now.getTime()) {
    return { valid: false, reason: 'expired' };
  }
  if (invite.uses_count >= invite.max_uses) return { valid: false, reason: 'exhausted' };
  const expectedEmail = invite.allowed_email?.trim().toLowerCase();
  if (expectedEmail) {
    const actualEmail = (email || '').trim().toLowerCase();
    if (!actualEmail || actualEmail !== expectedEmail) {
      return { valid: false, reason: 'email_mismatch' };
    }
  }
  return { valid: true };
}

export function evaluateSignupInviteGate(input: {
  inviteOnlyEnabled: boolean;
  inviteCode?: string | null;
}): InviteValidationResult {
  if (!input.inviteOnlyEnabled) return { valid: true };
  const normalized = normalizeInviteCode(input.inviteCode);
  if (!normalized) return { valid: false, reason: 'missing_code' };
  if (!isValidInviteCodeFormat(normalized)) return { valid: false, reason: 'invalid_format' };
  return { valid: true };
}

export function buildInviteShareUrl(origin: string, code: string): string {
  const normalized = normalizeInviteCode(code);
  const url = new URL('/auth', origin);
  url.searchParams.set('mode', 'signup');
  url.searchParams.set('invite', normalized);
  return url.toString();
}
