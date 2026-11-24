import { timingSafeEqual } from 'node:crypto';

export type WorkerAuthResult =
  | { authorized: true; mode: 'open' | 'secret' }
  | { authorized: false; reason: 'missing_header' | 'invalid_secret' };

export function verifyWorkerSecret(
  authorizationHeader: string | undefined,
  expectedSecret: string | undefined = process.env.WORKER_SHARED_SECRET,
): WorkerAuthResult {
  const secret = expectedSecret?.trim();
  if (!secret) {
    return { authorized: true, mode: 'open' };
  }
  if (!authorizationHeader) {
    return { authorized: false, reason: 'missing_header' };
  }
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { authorized: false, reason: 'missing_header' };
  }

  const providedBuf = Buffer.from(match[1].trim(), 'utf8');
  const expectedBuf = Buffer.from(secret, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return { authorized: false, reason: 'invalid_secret' };
  }
  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return { authorized: false, reason: 'invalid_secret' };
  }
  return { authorized: true, mode: 'secret' };
}

const DEFAULT_ORIGINS = [
  'http://localhost:8080',
  'http://localhost:5173',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:5173',
  'https://ilmsomiaqthhfyvgqnsp.supabase.co',
  'https://manga-wave-bienvenue-fusion.vercel.app',
];

export function parseAllowedOrigins(raw: string | undefined = process.env.ALLOWED_ORIGINS): string[] {
  const extras = (raw || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => /^https?:\/\/[^/\s]+$/.test(origin));
  return [...new Set([...DEFAULT_ORIGINS, ...extras])];
}

export type RateLimitDecision = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function createMemoryRateLimiter(options?: {
  windowMs?: number;
  maxRequests?: number;
  maxKeys?: number;
}) {
  const windowMs = options?.windowMs ?? 60_000;
  const maxRequests = options?.maxRequests ?? 120;
  const maxKeys = options?.maxKeys ?? 1_000;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function prune(now: number): void {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
    while (buckets.size > maxKeys) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  return {
    check(key: string, now = Date.now()): RateLimitDecision {
      if (buckets.size >= maxKeys) prune(now);
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSeconds: 0 };
      }
      if (existing.count >= maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
      }
      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: 0,
      };
    },
  };
}
