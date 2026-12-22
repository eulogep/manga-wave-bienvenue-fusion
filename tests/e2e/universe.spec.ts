import { expect, test } from '@playwright/test';

test('the kiosk opens this week’s issue and lets readers browse back issues', async ({ page }) => {
  await page.goto('/kiosque');
  const title = page.getByRole('heading', { level: 1, name: /Wave Hebdo n° \d+/ });
  await expect(title).toBeVisible();
  const current = await title.textContent();
  await expect(page.locator('.mw-story')).toHaveCount(5);
  await page.locator('.mw-rack a').first().click();
  await expect(title).not.toHaveText(current!);
  await expect(page).toHaveURL(/\?n=\d+$/);
  await expect(page.getByText('Ancien numéro', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^shiin/ }).click();
  await expect(page.locator('.mw-lexicon-gloss')).toContainText('le silence');
});

test('a wall can be composed with the mouse, undone, and survives a reload', async ({ page }) => {
  await page.goto('/mur');
  const items = page.locator('.mw-wall-item');
  await expect(items.first()).toBeVisible();
  const before = await items.count();
  await page.getByRole('button', { name: /^Ajouter go-go-go/ }).click();
  await expect(items).toHaveCount(before + 1);
  const added = items.last();
  await expect(added).toHaveAttribute('aria-pressed', 'true');
  const from = (await added.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 90, from.y + from.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  const to = (await added.boundingBox())!;
  expect(to.x - from.x).toBeGreaterThan(80);
  expect(to.x - from.x).toBeLessThan(100);
  await page.reload();
  await expect(items).toHaveCount(before + 1);
  expect(Math.abs((await items.last().boundingBox())!.x - to.x)).toBeLessThan(3);
  await items.last().focus();
  await page.keyboard.press('Delete');
  await expect(items).toHaveCount(before);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(items).toHaveCount(before + 1);
});

test('a drag is one undo step', async ({ page }) => {
  await page.goto('/mur');
  const item = page.locator('.mw-wall-item').last();
  await expect(item).toBeVisible();
  const from = (await item.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 - 120, from.y + from.height / 2, { steps: 12 });
  await page.mouse.up();
  expect((await item.boundingBox())!.x).toBeLessThan(from.x - 100);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(async () => Math.abs((await item.boundingBox())!.x - from.x)).toBeLessThan(2);
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeDisabled();
});

test('a shared wall opens for visitors without replacing their own', async ({ page }) => {
  await page.goto('/mur');
  await page.locator('.mw-wall-item').first().waitFor();
  await page.getByRole('button', { name: /^Ajouter ban/ }).click();
  const mine = await page.evaluate(() => localStorage.getItem('mw-wall'));
  await page.goto('/mur#mur=1_coeur_paysage_0~sdefaut_1_1_1_1~schoc_500_500_300_-50');
  await expect(page.getByRole('heading', { level: 1, name: 'Un mur de fan' })).toBeVisible();
  await expect(page.locator('.mw-wall-item')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('mw-wall'))).toBe(mine);
  await page.getByRole('button', { name: 'Partir de celui-ci' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mon mur' })).toBeVisible();
  await expect(page.locator('.mw-wall-item')).toHaveCount(1);
});

test('the wall downloads as a picture', async ({ page }) => {
  await page.goto('/mur');
  await page.locator('.mw-wall-item').first().waitFor();
  const waiting = page.waitForEvent('download', { timeout: 45_000 });
  await page.getByRole('button', { name: 'Télécharger l’image' }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('mon-mur-manga-wave.png');
});

test('the home page leads to both places without sideways scrolling on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Le Kiosque/ }).first()).toBeAttached({ timeout: 20_000 });
  for (const path of ['/', '/kiosque', '/mur']) {
    await page.goto(path);
    await page.locator('.mw-mag, .mw-wall').first().waitFor({ state: 'attached' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
