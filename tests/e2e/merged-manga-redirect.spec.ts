import { expect, test } from '@playwright/test';

// Fully mocked: nothing reaches the real database.
test('an old link to a merged duplicate opens the entry that was kept', async ({ page }) => {
  const kept = { id: 900, title: 'Série fusionnée', normalized_title: 'serie fusionnee', aliases: [], genre: ['Action'], status: 'ongoing', cover_image: null, description: 'Fiche gardée' };
  const ranked: unknown[] = [];
  await page.route('**/api/extract/**', (route) => route.fulfill({ status: 503, json: {} }));
  await page.route('**/rest/v1/**', (route) => {
    const url = new URL(route.request().url());
    const single = route.request().headers().accept?.includes('vnd.pgrst.object');
    if (url.pathname.endsWith('/rpc/rank_canonical_manga_sources')) ranked.push(route.request().postDataJSON());
    if (url.pathname.endsWith('/manga_redirects')) return route.fulfill({ json: url.searchParams.get('old_id') === 'eq.100' ? [{ manga_id: 900 }] : [] });
    if (url.pathname.endsWith('/mangas') && url.searchParams.get('id') === 'eq.900') return route.fulfill({ json: single ? kept : [kept] });
    return route.fulfill({ json: [] });
  });
  await page.goto('/manga/100');
  await expect(page.getByRole('heading', { name: 'Série fusionnée', level: 1 })).toBeVisible();
  await expect.poll(() => JSON.stringify(ranked.at(-1))).toContain('900');
});
