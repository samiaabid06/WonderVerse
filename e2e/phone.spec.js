import { test, expect, open, register, nav } from './helpers.js';
test('phone: pages fit the screen and the main flow works', async ({ page }) => {
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await open(page, 'globe'); await fits(); await nav(page, 'Destinations'); await expect(page.locator('.cards article')).toHaveCount(7); await fits(); await page.locator('.cards [data-save=wall]').click(); await register(page, 'Phone', 'phone@test.example'); await expect(page.locator('.cards [data-save=wall]')).toHaveText('Saved');
  await nav(page, 'My trips'); await fits(); await page.locator('#trips [data-add=wall]').click(); await expect(page.locator('.stop h3')).toHaveText('Great Wall of China'); await open(page, 'great-wall'); await expect(page.locator('#load')).toBeHidden(); await fits(); await page.click('#sheet'); await expect(page.locator('#pane')).toBeHidden();
});
