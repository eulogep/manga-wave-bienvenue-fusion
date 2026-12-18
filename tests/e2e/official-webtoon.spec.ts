import { expect, test } from '@playwright/test';

const REAL_CATALOG = process.env.T3026_REAL_CATALOG === '1';
let providerRequests = 0;
const proxyBodies: Array<Record<string, unknown>> = [];

const canonicalManga = {
  id: 42,
  aliases: ['Na Honjaman Level Up', '나 혼자만 레벨업'],
  artist: 'Dubu',
  author: 'Chugong',
  content_rating: null,
  country_of_origin: 'KR',
  cover_image: null,
  created_at: '2026-01-01T00:00:00Z',
  description: 'Un chasseur autrefois faible obtient un pouvoir qui change son destin.',
  genre: ['Action', 'Fantasy'],
  last_synced_at: '2026-09-10T00:00:00Z',
  manga_type: 'manhwa',
  mangadex_id: null,
  metadata_confidence: 'EXACT',
  metadata_external_id: '121496',
  metadata_source: 'jikan',
  metadata_updated_at: '2026-09-10T12:00:00Z',
  normalized_title: 'solo leveling',
  rating: 8.7,
  source_updated_at: '2026-09-10T00:00:00Z',
  status: 'completed',
  title: 'Solo Leveling',
  updated_at: '2026-09-10T12:00:00Z',
  views: 1000,
};

test.beforeEach(async ({ page }) => {
  providerRequests = 0;
  await page.route('**/api/extract/**', (route) => {
    providerRequests += 1;
    return route.fulfill({ status: 503, json: { error: 'Provider unavailable' } });
  });
  proxyBodies.length = 0;
  await page.route('**/functions/v1/comick-source-proxy', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    proxyBodies.push(body);
    if (body.action === 'search') {
      return route.fulfill({ json: { results: [
        { id: '1', title: 'Solo Leveling: Ragnarok', url: 'https://www.webtoons.com/en/action/ragnarok/list?title_no=1' },
        { id: '2', title: 'Solo Leveling', url: 'https://www.webtoons.com/en/action/solo-leveling/list?title_no=2', latestChapter: 200 },
      ] } });
    }
    return route.fulfill({ json: { chapters: Array.from({ length: 12 }, (_, i) => ({
      id: `${i + 1}`,
      number: i + 1,
      title: `Episode ${i + 1}`,
      url: `https://www.webtoons.com/en/action/solo-leveling/ep-${i + 1}/viewer?title_no=2&episode_no=${i + 1}`,
    })) } });
  });
  if (REAL_CATALOG) return;

  await page.route('**/rest/v1/mangas**', (route) => {
    const url = new URL(route.request().url());
    const exactId = url.searchParams.get('id')?.replace('eq.', '');
    if (exactId) return route.fulfill({ json: exactId === '42' ? [canonicalManga] : [] });
    return route.fulfill({ json: [canonicalManga] });
  });
  await page.route('**/rest/v1/manga_source_mappings**', (route) => route.fulfill({ json: [{
    available: true,
    created_at: '2026-01-01T00:00:00Z',
    id: 1,
    language: 'fr',
    last_synced_at: null,
    manga_id: 42,
    manually_verified: true,
    match_confidence: 1,
    metadata: {},
    normalized_source_title: 'solo leveling',
    source_id: 'originmanga',
    source_manga_id: 'fixture-solo-leveling',
    source_title: 'Solo Leveling',
    source_url: null,
    updated_at: '2026-01-01T00:00:00Z',
  }] }));
  await page.route('**/rest/v1/rpc/rank_canonical_manga_sources', (route) => route.fulfill({ json: [] }));
});

test('the official WEBTOON section links to webtoons.com only', async ({ page }) => {
  test.skip(REAL_CATALOG, 'Controlled fixture');
  // The section is off in production builds unless VITE_COMICK_SOURCE_ENABLED=true.
  test.skip(process.env.E2E_COMICK_SOURCE !== '1', 'Build with VITE_COMICK_SOURCE_ENABLED=true and set E2E_COMICK_SOURCE=1');
  await page.goto('/manga/42');
  const section = page.getByRole('region', { name: 'Lecture officielle sur WEBTOON' });
  await expect(section).toBeVisible();
  await expect(section.getByRole('link', { name: 'Lire sur WEBTOON' })).toHaveAttribute('href', /title_no=2$/);
  const episodes = section.getByRole('list', { name: 'Derniers épisodes sur WEBTOON' }).getByRole('link');
  await expect(episodes).toHaveCount(10);
  await expect(episodes.first()).toContainText('Ép. 12');
  for (const href of await episodes.evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    expect(href).toMatch(/^https:\/\/www\.webtoons\.com\//);
  }
  expect(proxyBodies.every((body) => body.action === 'search' || body.action === 'chapters')).toBe(true);
  await section.scrollIntoViewIfNeeded();
  });

test('no WEBTOON section without an exact title match', async ({ page }) => {
  test.skip(REAL_CATALOG, 'Controlled fixture');
  await page.unroute('**/functions/v1/comick-source-proxy');
  await page.route('**/functions/v1/comick-source-proxy', (route) => route.fulfill({ json: { results: [
    { id: '1', title: 'Solo Leveling: Ragnarok', url: 'https://www.webtoons.com/en/action/ragnarok/list?title_no=1' },
  ] } }));
  await page.goto('/manga/42');
  await expect(page.getByTestId('manga-detail-v2').getByRole('heading', { name: 'Solo Leveling', exact: true })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('region', { name: 'Lecture officielle sur WEBTOON' })).toHaveCount(0);
});
