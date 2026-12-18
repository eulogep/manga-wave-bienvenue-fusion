import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Fully mocked: no account is created and nothing reaches the real database.
const USER = '00000000-0000-4000-8000-000000000001';
const saved = (key: string, title: string, chapter: string, page: number, hours: number) => ({
  canonicalKey: key, source: 'originmanga', mangaId: key, mangaTitle: title, chapterId: `c${chapter}`, chapterNumber: chapter,
  pageIndex: page, totalPages: 20, readAt: new Date(Date.now() - hours * 3_600_000).toISOString(), progressPercent: (page + 1) * 5, language: 'fr',
});

async function open(page: Page, path: string, { history = true, signedIn = false } = {}) {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: { id: USER, email: 'qa@example.invalid' } }));
  await page.route('**/api/extract/**', (route) => route.fulfill({ status: 503, json: {} }));
  if (signedIn) {
    await page.route('**/rest/v1/user_reading_history?**', (route) => route.fulfill({ json: [
      { canonical_manga_id: 1, canonical_chapter_key: '1', page_index: 19, total_pages: 20, read_at: new Date().toISOString() },
    ] }));
    await page.route('**/rest/v1/user_canonical_reading_progress?**', (route) => route.fulfill({ json: [{
      canonical_key: 'a', canonical_manga_id: 1, last_provider: 'originmanga', last_provider_manga_id: 'a', manga_title: 'Série en cours',
      last_provider_chapter_id: 'c42', chapter_number: '42', page_index: 16, total_pages: 20, read_at: new Date().toISOString(), progress_percentage: 85, language: 'fr',
    }] }));
    const env = fs.readFileSync('.env', 'utf8').match(/^VITE_SUPABASE_URL=["']?https:\/\/([^.]+)/m);
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, exp })}.c2ln`, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: USER, email: 'qa@example.invalid', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } };
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${env?.[1]}-auth-token`, JSON.stringify(session)]);
  }
  if (history) await page.addInitScript((value) => localStorage.setItem('manga_wave_reading_history_v1', value), JSON.stringify([saved('a', 'Série en cours', '42', 16, 1), saved('b', 'Autre série', '7', 2, 30)]));
  await page.goto(path);
}

test('the bookmark resumes the exact chapter, can be hidden, and stays out of home and auth', async ({ page }) => {
  await open(page, '/collections');
  const bookmark = page.getByRole('complementary', { name: 'Lecture en cours' });
  await expect(bookmark).toContainText('Plus que 3 pages');
  await expect(bookmark.getByRole('link')).toHaveAttribute('href', /^\/read\/originmanga\/a\/c42/);
  await bookmark.getByRole('button').click();
  await expect(bookmark).toHaveCount(0);
  await page.goto('/auth');
  await expect(page.getByRole('button', { name: 'Se connecter', exact: true })).toBeVisible();
  await expect(bookmark).toHaveCount(0);
});

test('mobile thumb bar resumes, or offers a random title to a new reader', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/');
  const tabs = page.getByRole('navigation', { name: 'Navigation rapide' });
  await expect(tabs.getByRole('link', { name: 'Reprendre Série en cours, chapitre 42' })).toBeVisible();
  for (const link of await tabs.getByRole('link').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('a first visit shows no empty reading block', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/', { history: false });
  await expect(page.getByRole('navigation', { name: 'Navigation rapide' }).getByRole('link', { name: 'Au hasard' })).toHaveAttribute('href', '/random');
  await expect(page.getByRole('heading', { name: 'Continuer la lecture' })).toHaveCount(0);
});

test('signed-in home inks today in the week strip', async ({ page }, info) => {
  await open(page, '/', { signedIn: true });
  await expect(page.getByText('1 case encrée cette semaine')).toBeVisible();
  await expect(page.locator('.mw-week-panels [data-read="true"][data-today="true"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Série en cours' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('signed-in.png') });
});
