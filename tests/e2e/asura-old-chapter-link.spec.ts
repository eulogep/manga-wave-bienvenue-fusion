import { expect, test } from '@playwright/test';

// Fully mocked: nothing reaches the real database or AsuraScans.
test('a chapter link saved with an old weekly code keeps its number and its next chapter', async ({ page }) => {
  const chapter = (n: number) => ({ id: `/comics/nano-machine/chapter/${n}`, chapterNumber: String(n), title: `Chapter ${n}`, date: 'Recent', language: 'en', url: '' });
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/extract/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.includes('/detail/asurascans/')) return route.fulfill({ json: { manga: { id: 'nano-machine', title: 'Nano Machine', coverUrl: null, author: null, status: 'ongoing', genres: [], synopsis: null, chapters: [chapter(6), chapter(5), chapter(4)] } } });
    if (pathname.includes('/pages/asurascans/')) return route.fulfill({ json: { images: ['/cover-fallback.svg'], count: 1 } });
    return route.fulfill({ status: 503, json: {} });
  });
  const saved = encodeURIComponent('/comics/nano-machine-a2cee785/chapter/5');
  await page.goto(`/read/asurascans/nano-machine-a2cee785/${saved}?lang=en`);
  await expect(page).toHaveTitle(/Chapitre 5/);
  await expect(page.getByRole('combobox').filter({ hasText: /5/ }).first()).toBeAttached();
  await page.getByRole('button', { name: /chapitre suivant/i }).first().click();
  await expect(page).toHaveURL(/nano-machine%2Fchapter%2F6/);
});
