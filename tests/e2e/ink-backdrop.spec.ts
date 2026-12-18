import { expect, test, type Page } from '@playwright/test';

const works = [['Action'], ['Romance'], ['Horror'], ['Comedy'], ['Fantasy'], ['Slice of Life']].map((genre, i) => ({
  id: 810001 + i, title: `Œuvre ${i + 1}`, aliases: [], author: 'Auteur', genre, manga_type: 'manga', status: 'ongoing', rating: 8,
  cover_image: '/cover-fallback.svg', views: 1, created_at: '2026-01-01', content_rating: null, normalized_title: `oeuvre ${i}`,
  description: 'Dans une ville où la nuit ne finit pas, une jeune fille trouve la carte des étoiles.',
}));
const open = async (page: Page, rows: object[] = works) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/extract/**', (route) => route.fulfill({ status: 503, json: {} }));
  await page.route('**/rest/v1/mangas?**', (route) => route.fulfill({ json: /id=gt\.8/.test(decodeURIComponent(route.request().url())) ? [] : rows }));
  await page.goto('/');
  await expect(page.locator('.mw-spotlight-card').first()).toBeVisible();
};
const frame = (page: Page) => page.locator('.mw-spotlight .mw-ink').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test('each slide brings its own mood, sound word and gloss', async ({ page }) => {
  await open(page);
  const hero = page.locator('.mw-spotlight');
  const moods = new Set<string | null>();
  for (let i = 0; i < works.length; i += 1) {
    moods.add(await hero.getAttribute('data-mood'));
    await hero.getByRole('button', { name: 'Œuvre suivante' }).click();
  }
  expect(moods.size).toBe(6);
  await expect(hero.locator('.mw-spotlight-sound small')).toHaveText('do-do-do : ça charge, ça tremble');
  await expect(hero.locator('.mw-spotlight-hook')).toContainText('la carte des étoiles');
});

test('the backdrop moves, freezes on demand, and remembers it', async ({ page }) => {
  await open(page);
  const before = await frame(page);
  await expect.poll(() => frame(page)).not.toBe(before);
  await page.getByRole('button', { name: 'Figer le décor animé' }).first().click();
  await page.waitForTimeout(200);
  const frozen = await frame(page);
  await page.waitForTimeout(400);
  expect(await frame(page)).toBe(frozen);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Animer le décor' }).first()).toBeVisible();
});

test('reduced motion draws a still page and still changes mood', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.waitForTimeout(300);
  const still = await frame(page);
  await page.waitForTimeout(400);
  expect(await frame(page)).toBe(still);
  await expect(page.locator('.mw-ink-toggle')).toHaveCount(0);
  await page.getByRole('button', { name: 'Œuvre suivante' }).click();
  await expect.poll(() => frame(page)).not.toBe(still);
});

test('suggestive works stay out of the home showcase', async ({ page }) => {
  await open(page, [{ ...works[0], title: 'Titre suggestif', content_rating: 'suggestive' }, works[1]]);
  await expect(page.locator('.mw-spotlight h2')).toHaveText('Œuvre 2');
  await expect(page.locator('.mw-spotlight-card')).toHaveCount(1);
});
