import { test, expect, open, register, login, nav, drawn, PASS } from './helpers.js';
const AREA = { x: 480, y: 80, width: 600, height: 420 };

test('full journey: explore, sign up, save, plan, enquire, review, admin replies', async ({ page, browser }) => {
  await test.step('globe opens a destination', async () => {
    await open(page, 'globe'); await expect(page.locator('#pins button')).toHaveCount(7); await drawn(page, AREA);
    await page.locator('[data-pin=petra]').dispatchEvent('click'); await expect(page.locator('#card h2')).toHaveText('Petra'); await page.locator('#card').getByRole('button', { name: 'Step inside' }).click(); await expect(page).toHaveURL(/#petra$/);
  });
  await test.step('guided 360° photo', async () => {
    await expect(page.locator('#load')).toBeHidden(); await expect(page.locator('#spots button').first()).toBeAttached(); await drawn(page, AREA); await expect(page.locator('#pane h3')).toHaveText('Ad Deir, the Monastery');
    const yaw = () => page.evaluate(() => __wv.ph.yaw), a = await yaw(); await page.locator('#pane [data-stop="3"]').click(); await expect(page.locator('#pane h3')).toHaveText('The tea tent'); await expect.poll(yaw).not.toBeCloseTo(a, 1);
    await page.getByRole('tab', { name: 'Photo info' }).click(); await expect(page.locator('#pane')).toContainText('Gerd Eichmann'); await expect(page.locator('#pane')).toContainText('CC BY-SA 4.0');
  });
  await test.step('saving asks for an account, then finishes the save', async () => {
    await page.locator('.acts [data-save]').click(); await expect(page.locator('#signin')).toBeVisible(); await register(page, 'Meera', 'meera@test.example'); await expect(page.locator('.acts [data-save]')).toHaveText('Saved');
  });
  await test.step('search and filters', async () => {
    await nav(page, 'Destinations'); const c = page.locator('.cards article'); await expect(c).toHaveCount(7); await page.fill('#fq', 'rome'); await expect(c).toHaveCount(1); await page.fill('#fq', 'zzz'); await expect(page.locator('.cards')).toContainText('Nothing matches'); await page.fill('#fq', '');
    await page.selectOption('#fc', 'South America'); await expect(c).toHaveCount(2); await page.selectOption('#fc', 'All'); await page.selectOption('#fe', 'Ancient'); await expect(c).toHaveCount(2); await page.selectOption('#fe', 'All'); await page.selectOption('#fs', 'Saved only'); await expect(c).toHaveCount(1); await page.selectOption('#fs', 'Everything');
    await page.locator('.cards [data-add=taj]').click(); await expect(page.locator('#toast')).toContainText('Taj Mahal added'); await page.locator('.cards [data-add=colosseum]').click(); await expect(page.locator('#toast')).toContainText('Colosseum added');
  });
  await test.step('itinerary: name, date, nights, order, reload', async () => {
    await nav(page, 'My trips'); await page.fill('#tn', 'Honeymoon'); await page.locator('#tn').blur(); await expect(page.locator('#trips h1')).toHaveText('Honeymoon'); await page.fill('#td', '2027-03-18'); await page.locator('#td').blur(); await expect(page.locator('.stop').first()).toContainText('18 Mar 2027 to 21 Mar 2027');
    const more = page.locator('.stop').first().getByLabel('One night more'); await more.click(); await more.click(); await expect(page.locator('.stop').first()).toContainText('5 nights'); await page.getByLabel('Move Colosseum earlier').click(); await expect(page.locator('.stop h3').first()).toHaveText('Colosseum');
    await page.waitForLoadState('networkidle'); await page.reload(); await expect(page.locator('#trips h1')).toHaveText('Honeymoon'); await expect(page.locator('.stop h3')).toHaveText(['Colosseum', 'Taj Mahal']); await expect(page.locator('#trips .sub')).toContainText('2 stops, 8 nights');
  });
  await test.step('booking enquiry', async () => {
    await page.selectOption('#ep', 'Colosseum'); await page.fill('#et', '2'); await page.fill('#eq', 'Is <b>May</b> busy?'); await page.getByRole('button', { name: 'Send enquiry' }).click(); await expect(page.locator('#trips')).toContainText('Your enquiries'); await expect(page.locator('#trips .tr').last()).toContainText('New');
  });
  await test.step('review waits for approval', async () => {
    await open(page, 'taj-mahal'); await page.getByRole('tab', { name: 'Reviews' }).click(); await page.selectOption('#revn', '4'); await page.fill('#revt', '<img src=x onerror=alert(1)> Lovely at dawn'); await page.getByRole('button', { name: 'Send for approval' }).click(); await expect(page.locator('#toast')).toContainText('approved'); await expect(page.locator('#pane')).toContainText('No reviews yet');
  });
  await test.step('a traveller cannot open admin', async () => { await nav(page, 'Admin'); await expect(page.locator('#admin h1')).toHaveText('Admin only'); });
  const ctx = await browser.newContext({ baseURL: 'http://localhost:3199', viewport: { width: 1100, height: 680 }, reducedMotion: 'reduce' }), boss = await ctx.newPage(); await boss.route(/fonts\./, r => r.abort());
  await test.step('admin replies, approves, edits and hides', async () => {
    await open(boss, 'admin'); await login(boss, 'admin@test.example'); await expect(boss.locator('#admin h1')).toHaveText('Admin dashboard'); await expect(boss.locator('#admin')).toContainText('Is <b>May</b> busy?');
    await boss.getByLabel('Status of enquiry from Meera').selectOption('Contacted'); await expect(boss.locator('#toast')).toHaveText('Status updated'); await boss.getByRole('button', { name: 'Approve', exact: true }).click(); await expect(boss.getByRole('button', { name: 'Approved' })).toBeVisible();
    await boss.fill('#ed-petra', 'Edited by the admin'); await boss.locator('#ed-petra').blur(); await expect(boss.locator('#toast')).toHaveText('Description saved'); await boss.locator('[data-pub=machu]').click(); await expect(boss.locator('[data-pub=machu]')).toHaveText('Hidden');
  });
  await test.step('the traveller sees every change', async () => {
    await open(page, 'trips'); await page.reload(); await expect(page.locator('#trips .tr').last()).toContainText('Contacted'); await nav(page, 'Destinations'); await expect(page.locator('.cards article')).toHaveCount(6); await expect(page.locator('.cards')).toContainText('Edited by the admin');
    await open(page, 'taj-mahal'); await page.getByRole('tab', { name: 'Reviews' }).click(); await expect(page.locator('#avg')).toHaveText('4.0 out of 5, from 1 review'); await expect(page.locator('#pane')).toContainText('Lovely at dawn'); await expect(page.locator('#pane img')).toHaveCount(0);
    await open(page, 'machu-picchu'); await expect(page.locator('#globe')).toBeVisible();
  });
  await test.step('sign out clears private data', async () => { await page.click('#who'); await expect(page.locator('#who')).toHaveText('Sign in'); await nav(page, 'My trips'); await expect(page.locator('#trips h1')).toHaveText('Plan your trip'); });
  await boss.locator('[data-pub=machu]').click(); await expect(boss.locator('[data-pub=machu]')).toHaveText('Published'); await ctx.close();
});

test('wrong password and duplicate account show clear messages', async ({ page }) => {
  await open(page, 'globe'); await page.click('#who'); await page.fill('#smail', 'admin@test.example'); await page.fill('#spass', 'definitely-wrong'); await page.click('#sgo'); await expect(page.locator('#serr')).toHaveText('Email or password is wrong.');
  await page.click('#sswap'); await page.fill('#sname', 'Copy'); await page.fill('#spass', PASS); await page.click('#sgo'); await expect(page.locator('#serr')).toContainText('already exists');
});

test('all seven real photos load and draw', async ({ page }) => {
  for (const slug of ['taj-mahal', 'great-wall', 'petra', 'colosseum', 'chichen-itza', 'machu-picchu', 'christ-the-redeemer']) await test.step(slug, async () => { await open(page, slug); await expect(page.locator('#load')).toBeHidden(); await drawn(page, AREA); });
});

test('3D tour, time of day and walking work', async ({ page }) => {
  await open(page, 'taj-mahal'); await page.getByRole('button', { name: '3D tour' }).click(); await expect(page.locator('#cap')).toHaveText('Dawn at the reflecting pool'); await drawn(page, AREA); await page.locator('#hour').fill('21'); await expect(page.locator('#hourout')).toHaveText('21:00 Night');
  await page.getByRole('button', { name: 'Walk in 3D' }).click(); const z = () => page.evaluate(() => __wv.wk.z), a = await z(); await page.keyboard.down('w'); await expect.poll(async () => a - await z()).toBeGreaterThan(.5); await page.keyboard.up('w');
});

test('the journey scrolls from the first wonder to the last', async ({ page }) => {
  await open(page, 'journey'); await expect(page.locator('#journey section')).toHaveCount(7); await expect(page.locator('#dots .on')).toHaveAttribute('aria-label', 'Taj Mahal'); await page.evaluate(() => { const j = document.querySelector('#journey'); j.scrollTop = j.scrollHeight; }); await expect(page.locator('#dots .on')).toHaveAttribute('aria-label', 'Christ the Redeemer', { timeout: 90000 });
});

test('the guided project tour visits all eight steps', async ({ page }) => {
  await open(page, 'globe'); await page.click('#tourgo'); const heads = []; for (let i = 0; i < 8; i++) { await expect(page.locator('#guide small')).toHaveText(`Project walkthrough, step ${i + 1} of 8`); heads.push(await page.locator('#guide h2').textContent()); await page.locator('#guide [data-g="1"]').click(); } expect(new Set(heads).size).toBe(8); await expect(page.locator('#guide')).toBeHidden();
});
