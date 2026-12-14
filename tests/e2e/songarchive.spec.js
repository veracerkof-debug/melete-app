// «Песни»: архив (слово автора 01.12.2026) — из карточки в архив, список без неё, фильтр «Архив», возврат
import { test, expect } from './melete.js';
test('песни: в архив из карточки, видна в фильтре «Архив», возврат одним нажатием', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const songs = ['Альфа', 'Бета', 'Гамма'].map((n, i) => ({ id: 'q' + i, title: n, created: Date.now() }));
  await melete.open({ songs });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(600);
  await expect(page.locator('button.stile3')).toHaveCount(3);
  const hold = async (name) => { const b = await page.locator('button.stile3', { hasText: name }).boundingBox(); await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(400); };
  const more = async (label) => { await page.locator('.sfmore summary').click(); await page.locator('[data-sfact]', { hasText: label }).click(); await page.waitForTimeout(500); };
  await hold('Бета'); await more('В архив');
  await expect(page.locator('button.stile3')).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs.find((s) => s.id === 'q1').archived)).toBe(true);
  await page.click('[data-act="songview"]'); await page.click('#sheetLayer [data-sv="filter"]'); await page.waitForTimeout(500); await page.click('[data-sf="flt:x:arch"]'); await page.waitForTimeout(400);
  await expect(page.locator('button.stile3')).toHaveCount(1);
  await hold('Бета'); await more('Вернуть из архива');
  await expect(page.locator('button.stile3')).toHaveCount(3);
  expect(await page.evaluate(() => 'archived' in JSON.parse(localStorage.getItem('practice.v1')).songs.find((s) => s.id === 'q1'))).toBe(false);
  expect(errors).toEqual([]);
});
