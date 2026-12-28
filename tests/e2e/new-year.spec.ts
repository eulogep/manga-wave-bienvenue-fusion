import { expect, test, type Page } from '@playwright/test';

const MIDNIGHT = Date.parse('2026-12-31T23:00:00Z');
// The logic is the same without motion, and headless browsers draw in software: only the
// tests about movement turn it on.
test.use({ viewport: { width: 900, height: 700 }, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

// The site corrects a wrong device clock from the server's Date header. Tests own the clock, so
// that request fails (and no service worker lets it through), except where the correction is tested.
test.beforeEach(({ context }) => context.route('**/robots.txt', (route) => route.abort()));

/** The home strip only loads once the reader gets close to it. */
const reachStrip = async (page: Page) => {
  // The slot swaps its content while we scroll to it, so look it up again each time.
  await expect(async () => {
    await page.evaluate(() => document.querySelector('.mw-season-space, .mw-season-strip')?.scrollIntoView({ block: 'center' }));
    await expect(page.locator('.mw-season-strip')).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
};

const units = (page: Page) => page.locator('.mw-plate-number').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.unit));
const open = async (page: Page, time: number, path = '/2027') => {
  await page.clock.install({ time });
  await page.goto(path);
  await expect(page.getByTestId('season-plate')).toBeVisible();
};

test('le passage à minuit : les cases s’épuisent, la page se tourne, sans valeur négative', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, MIDNIGHT - 150_000);
  await expect.poll(() => units(page)).toEqual(['minutes', 'seconds']);
  await page.clock.fastForward(45_000);
  await expect.poll(() => units(page)).toEqual(['strikes']);
  await page.clock.fastForward(70_000);
  const left = Number(await page.locator('.mw-plate-number b').textContent());
  expect(left).toBeGreaterThan(0); expect(left).toBeLessThan(39);
  await expect(page.locator('h1')).toHaveText('La dernière case');
  await page.clock.fastForward(40_000);
  await expect(page.locator('h1')).toHaveText('La première case');
  expect(await units(page)).toEqual([]);
  await expect(page.getByRole('status').filter({ hasText: 'Bonne année 2027' })).toHaveCount(1);
  await expect(page.locator('#premiere-case')).toBeVisible();
  // Winter stops with the year.
  await expect(page.locator('.mw-snow-layer')).toHaveCount(0);
});

test('au réveil d’un appareil en veille, l’heure est relue et non rattrapée', async ({ page }) => {
  await open(page, MIDNIGHT - 5 * 3_600_000);
  await expect.poll(() => units(page)).toEqual(['hours', 'minutes', 'seconds']);
  // A sleeping device: the clock jumps and no timer fires in between.
  await page.clock.setSystemTime(MIDNIGHT + 6 * 3_600_000);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect(page.locator('h1')).toHaveText('La première case');
});

for (const zone of ['America/New_York', 'Asia/Tokyo']) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });
    test(`minuit reste celui de Paris (${zone})`, async ({ page }) => {
      await open(page, MIDNIGHT - 30_000);
      await expect(page.locator('h1')).toHaveText('La dernière case');
      await expect(page.getByText(/^Chez toi, il sera/)).toBeVisible();
      await page.clock.fastForward(31_000);
      await expect(page.locator('h1')).toHaveText('La première case');
    });
  });
}

test('arriver après minuit montre 2027 directement, sans rejouer la transition', async ({ page }) => {
  await open(page, MIDNIGHT + 86_400_000);
  await expect(page.locator('h1')).toHaveText('La première case');
  expect(await units(page)).toEqual([]);
  await page.getByRole('button', { name: 'Revoir minuit' }).click();
  await expect(page.locator('h1')).toHaveText('La dernière case');
  await page.clock.fastForward(13_000);
  await expect(page.locator('h1')).toHaveText('La première case');
});

test('la saison s’ouvre et se referme seule, et le lien partagé reste valable ensuite', async ({ page }) => {
  await page.clock.setFixedTime(MIDNIGHT + 8 * 86_400_000);
  await page.goto('/');
  await expect(page.getByTestId('season-obi')).toHaveCount(0);
  await expect(page.locator('.mw-season-strip')).toHaveCount(0);
  await expect(page.getByTestId('ambient-theme-toggle')).toHaveText('Ambiance : Classique');
  await page.goto('/2027');
  await expect(page.locator('h1')).toHaveText('La première case');
});

test('le bandeau se range, l’ambiance se désactive, et rien n’apparaît dans le Reader', async ({ page }) => {
  await page.clock.setFixedTime(MIDNIGHT - 2 * 86_400_000);
  await page.goto('/');
  await expect(page.getByTestId('season-obi')).toContainText('2 jours');
  await reachStrip(page);
  await page.getByRole('button', { name: 'Ranger le bandeau du Nouvel An' }).click();
  await page.reload();
  await reachStrip(page);
  await expect(page.getByTestId('season-obi')).toHaveCount(0);
  await page.getByTestId('ambient-theme-toggle').click();
  await expect(page.locator('.mw-season-strip')).toHaveCount(0);
  await page.evaluate(() => localStorage.clear());
  await page.goto('/read/mangadex/x/y');
  await expect(page.getByTestId('season-obi')).toHaveCount(0);
});

test('un appareil mal réglé est remis à l’heure du serveur', async ({ page, context }) => {
  await context.route('**/robots.txt', (route) => route.fulfill({ status: 200, headers: { date: new Date(MIDNIGHT - 2 * 3_600_000).toUTCString() } }));
  await open(page, MIDNIGHT + 40 * 86_400_000);
  await expect(page.locator('h1')).toHaveText('La dernière case');
  await expect.poll(() => units(page)).toEqual(['hours', 'minutes', 'seconds']);
});

test('deux onglets passent minuit ensemble, chacun sur l’horloge', async ({ context }) => {
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) await open(page, MIDNIGHT - 3_000);
  for (const page of pages) { await page.clock.fastForward(4_000); await expect(page.locator('h1')).toHaveText('La première case'); }
});

test('animations réduites : dessin fini, compteur juste, transition immédiate', async ({ page }) => {
  await open(page, MIDNIGHT - 20_000);
  await expect(page.locator('h1')).toHaveText('La dernière case');
  await expect(page.getByRole('button', { name: /dessin/ })).toHaveCount(0);
  const before = await page.locator('.mw-plate canvas').evaluate((node: HTMLCanvasElement) => node.toDataURL().length);
  await page.clock.fastForward(21_000);
  await expect(page.locator('h1')).toHaveText('La première case');
  const after = await page.locator('.mw-plate canvas').evaluate((node: HTMLCanvasElement) => node.toDataURL().length);
  expect(after).not.toBe(before);
});

test('première case : on encre, on annule, le dessin survit au rechargement et se télécharge', async ({ page }) => {
  await page.goto('/2027?apercu=2027-01-02T10:00:00');
  const canvas = page.getByTestId('first-panel-canvas');
  await canvas.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Télécharger ma case' })).toBeDisabled();
  const box = (await canvas.boundingBox())!;
  for (const y of [0.3, 0.5]) {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * (y + 0.1), { steps: 12 });
    await page.mouse.up();
  }
  await expect(canvas).toHaveAccessibleName(/2 traits de ta main/);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(canvas).toHaveAccessibleName(/1 trait de ta main/);
  await page.getByLabel('Ton mot pour 2027').fill('Lire dehors');
  await page.reload();
  await expect(canvas).toHaveAccessibleName(/1 trait de ta main, avec les mots « Lire dehors »/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger ma case' }).click()]);
  expect(download.suggestedFilename()).toBe('ma-premiere-case-2027.png');
});
