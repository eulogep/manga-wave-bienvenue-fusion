import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Fully mocked: no account is created and nothing reaches the real database.
const USER = '00000000-0000-4000-8000-000000000001';
const PAGE = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200"><rect width="800" height="1200" fill="#c33"/></svg>');

async function openPrivateLibrary(page: Page, pageCount: number) {
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, exp })}.c2ln`;
  const session = { access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: USER, email: 'qa@example.invalid', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } };
  const project = fs.readFileSync('.env', 'utf8').match(/^VITE_SUPABASE_URL=["']?https:\/\/([^.]+)/m)?.[1];
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${project}-auth-token`, JSON.stringify(session)]);

  const refused: string[] = [];
  const served = new Set<string>();
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: session.user }));
  await page.route('**/api/extract/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().headers().authorization !== `Bearer ${token}`) {
      refused.push(pathname);
      return route.fulfill({ status: 401, json: {} });
    }
    if (pathname.includes('/stripstream/thumbnail/') || pathname.includes('/stripstream/page/')) {
      served.add(pathname);
      return route.fulfill({ contentType: 'image/svg+xml', body: PAGE });
    }
    if (pathname.includes('/pages/stripstream/')) {
      return route.fulfill({ json: { images: Array.from({ length: pageCount }, (_, index) => `/api/extract/stripstream/page/book-1/${index + 1}`), count: pageCount } });
    }
    if (pathname.includes('/detail/stripstream/')) {
      return route.fulfill({ json: { manga: {
        id: 'serie-1', title: 'Bibliothèque privée', coverUrl: '/api/extract/stripstream/thumbnail/book-1', author: null, status: 'ongoing', genres: ['Action'], synopsis: 'Test',
        chapters: [{ id: 'book-1', chapterNumber: '1', title: null, date: '2026-01-01', language: 'fr', url: '' }],
      } } });
    }
    return route.fulfill({ status: 503, json: {} });
  });

  return { served, refused };
}

const imageLoaded = (page: Page, selector: string) => page.locator(selector).first().evaluate((img: HTMLImageElement) => img.src.startsWith('blob:') && img.naturalWidth > 0);

test('a member sees private library covers and pages, which need their session', async ({ page }) => {
  const { served, refused } = await openPrivateLibrary(page, 4);

  await page.goto('/manga/serie-1?source=stripstream');
  await expect.poll(() => imageLoaded(page, 'img[alt*="Bibliothèque privée"]')).toBe(true);
  expect([...served]).toContain('/api/extract/stripstream/thumbnail/book-1');

  await page.goto('/read/stripstream/serie-1/book-1');
  await expect.poll(() => imageLoaded(page, 'img[alt="Page 1"]')).toBe(true);
  await expect.poll(() => served.has('/api/extract/stripstream/page/book-1/2')).toBe(true);
  expect(refused).toEqual([]);
});

test('resuming far into a long volume only downloads the pages around the reader', async ({ page }) => {
  const { served } = await openPrivateLibrary(page, 60);
  await page.addInitScript(() => localStorage.setItem('manga_wave_reader_preferences_v3', JSON.stringify({ mode: 'vertical' })));
  await page.goto('/read/stripstream/serie-1/book-1?page=40');
  await expect.poll(() => imageLoaded(page, 'img[alt="Page 41"]')).toBe(true);
  await expect(page.locator('img[alt="Page 41"]')).toBeInViewport();
  await page.waitForTimeout(1500);
  const pages = [...served].filter((path) => path.includes('/page/'));
  expect(pages.length).toBeLessThan(16);
  // Scrolling back still loads the pages that were skipped.
  await page.locator('[data-reader-page="10"]').scrollIntoViewIfNeeded();
  await expect.poll(() => imageLoaded(page, 'img[alt="Page 11"]')).toBe(true);
});
