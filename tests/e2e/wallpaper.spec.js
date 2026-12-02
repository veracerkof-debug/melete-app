// Обои «Жидкого стекла»: выбор картинки → data-wall и переменная на html; «Убрать» снимает; перезагрузка сохраняет
import { test, expect } from './melete.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGNk+M+AClBZTCSBUQ3Dh0EAAFgFAQ0rgJ0nAAAAAElFTkSuQmCC', 'base64');

test('обои: выбор, перезагрузка, удаление', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { glass: true } });
  const de = page.locator('html');
  await expect(de).toHaveAttribute('data-gmode', 'clear');
  await expect(de).not.toHaveAttribute('data-wall', /.*/);
  expect(await page.evaluate(() => indexedDB.databases ? indexedDB.databases().then((l) => l.some((d) => d.name === 'melete.wall')) : false)).toBe(false); // без обоев база не открывалась
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  const pick = page.locator('[data-wallpick]');
  await expect(pick).toBeVisible();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), pick.click()]);
  await fc.setFiles({ name: 'w.png', mimeType: 'image/png', buffer: PNG });
  await expect(de).toHaveAttribute('data-wall', '', { timeout: 8000 });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gl-wall'))).toContain('blob:');
  await expect(de).toHaveAttribute('data-wall-lum', /dark|light/);
  await page.reload(); await page.waitForTimeout(2000);
  await expect(de).toHaveAttribute('data-wall', '');
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  await page.click('[data-wallclear]');
  await expect(de).not.toHaveAttribute('data-wall', /.*/);
  expect(await page.evaluate(() => localStorage.getItem('melete.wall'))).toBeNull();
  expect(errors).toEqual([]);
});
