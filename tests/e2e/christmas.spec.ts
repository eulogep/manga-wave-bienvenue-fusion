import { expect, test } from '@playwright/test';

for (const [date, visible] of [['2026-12-26T12:00:00', true], ['2027-07-14T12:00:00', false]] as const) {
  test(`décor de Noël ${visible ? 'présent' : 'absent'} le ${date.slice(0, 10)}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(date));
    await page.goto('/');
    await expect(page.locator('.mw-ambient-bg')).toHaveAttribute('data-theme', visible ? 'christmas' : 'default');
    await expect(page.locator('.mw-paper-garland')).toHaveCount(visible ? 1 : 0);
    await expect(page.locator('.mw-snow-bank')).toHaveCount(visible ? 1 : 0);
  });
}

test('le bouton retire Noël, même avec les animations réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'));
  await page.goto('/');
  const button = page.getByTestId('ambient-theme-toggle');
  await button.click();
  await expect(button).toHaveText('Ambiance : Classique');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.mw-paper-garland')).toHaveCount(0);
  await button.click();
  await expect(button).toHaveText('Ambiance : Noël');
  expect(await page.evaluate(() => localStorage.getItem('mw-ambient-theme'))).toBe('auto');
});

test('la neige se fige avec les animations réduites', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'));
  await page.goto('/');
  await expect(page.locator('.mw-paper-snow span').first()).toHaveCSS('animation-play-state', 'paused');
});
