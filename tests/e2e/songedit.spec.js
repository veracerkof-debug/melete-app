// Карточка песни: удержать плитку текста / инфо — правка на месте, ✓ сохраняет (29.11.2026)
import { test, expect } from './melete.js';
test('песня: удержание плитки текста и инфо — правка на месте', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 'q0', title: 'Альфа', notes: 'Am F C G', created: Date.now() }] });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(600);
  await page.locator('button.stile3').first().click(); await page.waitForTimeout(500);
  const hold = async (sel) => { const b = await page.locator(sel).first().boundingBox(); await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(300); };
  await hold('[data-edtext]');
  await page.fill('[data-ed-ta]', 'Dm G C');
  await page.click('[data-ed-ok]'); await page.waitForTimeout(400);
  await expect(page.locator('.matrow[data-mat-i="0"]')).toContainText('Dm G C');
  await hold('[data-edinfo]');
  await page.fill('[data-f="currentBpm"]', '90');
  await page.fill('[data-f="title"]', 'Омега');
  await page.click('[data-ed-ok]'); await page.waitForTimeout(400);
  await expect(page.locator('.large')).toContainText('Омега');
  await expect(page.locator('.shero')).toContainText('90');
  await hold('[data-edtext]');
  await page.fill('[data-ed-ta]', 'отмена');
  await page.click('[data-ed-no]'); await page.waitForTimeout(300);
  await expect(page.locator('.matrow[data-mat-i="0"]')).toContainText('Dm G C');
  expect(errors).toEqual([]);
});
