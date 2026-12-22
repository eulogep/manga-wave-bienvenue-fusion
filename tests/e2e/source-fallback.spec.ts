import { expect, test, type Page } from '@playwright/test';

// Fully mocked: nothing reaches the real database or the real sites.
const CHAPTER = 'https://mangaskai.com/manga/kagurabachi/chapitre-1/';
const manga = (id: string, title: string, chapterId: string, language: string) => ({
  manga: { id, title, coverUrl: null, author: null, status: 'ongoing', genres: [], synopsis: null, chapters: [{ id: chapterId, chapterNumber: '1', title: null, date: '', language, url: '' }] },
});

async function openWithFailingSource(page: Page, extract: (path: string) => object | null | Promise<object | null>) {
  const requested: string[] = [];
  await page.route('**/rest/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/manga_source_mappings')) {
      return route.fulfill({ json: url.searchParams.has('source_manga_id') ? [{ id: 366 }] : [{ source_id: 'crunchyscan', source_manga_id: 'kagura-bachi' }, { source_id: 'mangasorigines', source_manga_id: 'kagurabachi' }] });
    }
    if (url.pathname.endsWith('/mangas') && url.searchParams.get('id') === 'eq.366') {
      return route.fulfill({ json: { title: 'Kagurabachi', aliases: [], mangadex_id: null } });
    }
    return route.fulfill({ json: [] });
  });
  await page.route(/\/mangadex-api\/|\/\/api\.mangadex\.org\//, (route) => route.fulfill({ json: { data: [], total: 0 } }));
  await page.route('**/api/extract/**', async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.replace('/api/extract', ''));
    requested.push(path);
    if (path.startsWith('/detail/mangasorigines/')) return route.fulfill({ json: manga('kagurabachi', 'Kagurabachi', CHAPTER, 'fr') });
    const answer = await extract(path);
    return answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 502, json: { error: 'Le fournisseur a répondu 404.' } });
  });
  await page.goto(`/read/mangasorigines/kagurabachi/${encodeURIComponent(CHAPTER)}?lang=fr`);
  return requested;
}

test('a blocked source is replaced by the French edition our catalogue already knows', async ({ page }) => {
  const requested = await openWithFailingSource(page, (path) => {
    if (path === '/detail/crunchyscan/kagura-bachi') return manga('kagura-bachi', 'Kagura Bachi Scan VF', 'kagura-bachi-1', 'fr');
    if (path === '/pages/crunchyscan/kagura-bachi-1') return { images: ['/cover-fallback.svg'], count: 1 };
    return null;
  });
  await expect(page).toHaveURL(/\/read\/crunchyscan\/kagura-bachi\/kagura-bachi-1/, { timeout: 15_000 });
  await expect(page.getByAltText('Page 1', { exact: true })).toBeVisible();
  expect(requested.filter((path) => path.startsWith('/pages/mangasorigines/'))).toHaveLength(1);
  expect(requested.some((path) => path.startsWith('/search/crunchyscan'))).toBe(false);
});

test('without any other edition, the reader explains why and what to do', async ({ page }) => {
  await openWithFailingSource(page, () => null);
  await expect(page.getByText(/ne répond pas pour ce chapitre/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Le chapitre 1 n’existe sur aucune autre source.*réessayez plus tard/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible();
});

test('a source that already failed does not cut short the wait for a slower one', async ({ page }) => {
  await openWithFailingSource(page, async (path) => {
    if (path === '/detail/crunchyscan/kagura-bachi') return manga('kagura-bachi', 'Kagura Bachi Scan VF', 'kagura-bachi-1', 'fr');
    if (path === '/search/scanvf') {
      await new Promise((resolve) => { setTimeout(resolve, 2_500); });
      return { results: [{ id: 'kagurabachi', title: 'Kagurabachi', coverUrl: null, status: 'ongoing', rating: null, genres: [], author: null, url: '' }] };
    }
    if (path === '/detail/scanvf/kagurabachi') return manga('kagurabachi', 'Kagurabachi', 'kagurabachi/chapitre-1', 'fr');
    if (path.startsWith('/pages/scanvf/')) return { images: ['/cover-fallback.svg'], count: 1 };
    return null;
  });
  await expect(page).toHaveURL(/\/read\/scanvf\//, { timeout: 20_000 });
  await expect(page.getByAltText('Page 1', { exact: true })).toBeVisible();
});
