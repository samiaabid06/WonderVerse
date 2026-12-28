import { test as base, expect } from '@playwright/test';
export { expect };
export const PASS = process.env.E2E_PASS;
// Any script error on any page fails the test. Web fonts are blocked so runs need no internet.
export const test = base.extend({ page: async ({ page }, use) => { const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|status of 4\d\d/.test(m.text())) errs.push(m.text()); }); await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await use(page); expect(errs, 'script errors').toEqual([]); } });
export const open = async (page, hash) => { await page.goto('/#' + hash); await page.waitForFunction(() => window.__wv); await expect(page.locator('#who')).toHaveText(/Sign/); };
export const register = async (page, name, email) => { const d = page.locator('#signin'); if (!await d.isVisible()) await page.click('#who'); await page.click('#sswap'); await page.fill('#sname', name); await page.fill('#smail', email); await page.fill('#spass', PASS); await page.click('#sgo'); await expect(d).toBeHidden(); await expect(page.locator('#who')).toHaveText('Sign out'); };
export const login = async (page, email) => { await page.click('#who'); await page.fill('#smail', email); await page.fill('#spass', PASS); await page.click('#sgo'); await expect(page.locator('#who')).toHaveText('Sign out'); };
export const nav = (page, name) => page.locator('nav').getByRole('button', { name, exact: true }).click();
// The 3D canvas really drew something: a screenshot of flat colour compresses to almost nothing
export const drawn = async (page, clip) => { await expect.poll(async () => (await page.screenshot({ clip, type: 'png', timeout: 60000 })).length, { timeout: 90000 }).toBeGreaterThan(40000); };
