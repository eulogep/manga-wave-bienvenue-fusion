import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allowedImageUrl,
  parseExtraImageHosts,
  resolveImageReferer,
} from '../dist/lib/image-allowlist.js';
import {
  createMemoryRateLimiter,
  parseAllowedOrigins,
  verifyWorkerSecret,
} from '../dist/lib/worker-auth.js';

test('allowedImageUrl accepts HTTPS hosts for FR and EN sources including new extractors', () => {
  assert.ok(allowedImageUrl('https://mangas-origines.fr/wp-content/uploads/page-01.webp'));
  assert.ok(allowedImageUrl('https://cdn.mangas-origines.fr/chapters/1.jpg'));
  assert.ok(allowedImageUrl('https://manga-scantrad.io/wp-content/uploads/ch1/01.jpg'));
  assert.ok(allowedImageUrl('https://stockage.manga-scantrad.com/manga_1/1.jpg'));
  assert.ok(allowedImageUrl('https://i2.mangakatana.com/token/01.jpg'));
  assert.ok(allowedImageUrl('https://sushiscan.fr/wp-content/uploads/cover.jpg'));
});

test('allowedImageUrl blocks HTTP, credentials, internal IPs and unknown hosts', () => {
  assert.equal(allowedImageUrl('http://mangas-origines.fr/cover.jpg'), null);
  assert.equal(allowedImageUrl('https://127.0.0.1/secret'), null);
  assert.equal(allowedImageUrl('https://169.254.169.254/latest/meta-data/'), null);
  assert.equal(allowedImageUrl('https://evil.example.com/mangas-origines.fr.jpg'), null);
  assert.equal(allowedImageUrl('https://user:pass@mangas-origines.fr/page.jpg'), null);
});

test('allowedImageUrl supports EXTRA_IMAGE_HOST_SUFFIXES cleanly', () => {
  const extras = parseExtraImageHosts('cdn.custom-mirror.fr, invalid host, .extra-cdn.net');
  assert.deepEqual(extras, ['cdn.custom-mirror.fr', 'extra-cdn.net']);
  assert.ok(allowedImageUrl('https://img.extra-cdn.net/p1.webp', extras));
});

test('resolveImageReferer rejects non-HTTPS referers and falls back to target origin', () => {
  const target = new URL('https://cdn.mangas-origines.fr/p1.webp');
  assert.equal(resolveImageReferer(target, 'https://mangas-origines.fr/oeuvre/test/'), 'https://mangas-origines.fr/oeuvre/test/');
  assert.equal(resolveImageReferer(target, 'http://evil.example.com/'), 'https://cdn.mangas-origines.fr/');
  assert.equal(resolveImageReferer(target, 'not-a-url'), 'https://cdn.mangas-origines.fr/');
});

test('verifyWorkerSecret allows open mode when unset and enforces exact Bearer match when set', () => {
  assert.deepEqual(verifyWorkerSecret(undefined, ''), { authorized: true, mode: 'open' });
  assert.deepEqual(verifyWorkerSecret(undefined, 'top-secret-123'), { authorized: false, reason: 'missing_header' });
  assert.deepEqual(verifyWorkerSecret('Basic abc', 'top-secret-123'), { authorized: false, reason: 'missing_header' });
  assert.deepEqual(verifyWorkerSecret('Bearer wrong', 'top-secret-123'), { authorized: false, reason: 'invalid_secret' });
  assert.deepEqual(verifyWorkerSecret('Bearer top-secret-123', 'top-secret-123'), { authorized: true, mode: 'secret' });
});

test('parseAllowedOrigins merges valid custom origins without duplicates', () => {
  const origins = parseAllowedOrigins('https://custom.example.com/, invalid-url, http://localhost:5173');
  assert.ok(origins.includes('https://custom.example.com'));
  assert.ok(origins.includes('http://localhost:5173'));
  assert.ok(!origins.includes('invalid-url'));
});

test('createMemoryRateLimiter caps requests within window and resets afterwards', () => {
  const limiter = createMemoryRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  assert.equal(limiter.check('1.2.3.4', 1_000).allowed, true);
  assert.equal(limiter.check('1.2.3.4', 2_000).allowed, true);
  const blocked = limiter.check('1.2.3.4', 3_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 8);
  assert.equal(limiter.check('1.2.3.4', 11_001).allowed, true);
});
