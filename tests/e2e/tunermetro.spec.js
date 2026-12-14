// Тюнер и метроном (разбор экранов, 14.12.2026): подсказка про колки — один раз; в настройках тюнера нет дубля «Режим новичка»;
// режимы метронома — одной плашкой под колесом, касание открывает их настройки
import { test, expect } from './melete.js';

test('метроном: включённый тренер — плашка «+N / M т.», касание — настройки', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.openTool('metro');
  await page.waitForSelector('.mv', { timeout: 10_000 });
  await expect(page.locator('.mv .mchip')).toHaveCount(0); // ничего не включено — плашки нет
  // включить тренер в настройках (⚙ среди плиток)
  await page.click('.mv .mtile[data-s="more"]'); await page.waitForTimeout(400);
  await page.click('.sheet label:has([data-sw="tr"])'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await expect(page.locator('.mv .mchip')).toHaveCount(1);
  await expect(page.locator('.mv .mchip')).toContainText(' т.');
  await page.locator('.mv .mchip').click(); await page.waitForTimeout(400);
  await expect(page.locator('#sheetLayer [data-sw="tr"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('тюнер: подсказка про колки один раз, в настройках нет «Режим новичка»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.openTool('tuner');
  await page.waitForSelector('.tclean, .tbeg', { timeout: 10_000 });
  test.skip(!(await page.locator('.tclean [data-x="tmode"]').count()), 'нет переключателя режима (уровень новичка или профи)');
  if (await page.locator('.tclean [data-x="tmode"][data-v="beg"][aria-pressed="false"]').count()) { await page.click('.tclean [data-x="tmode"][data-v="beg"]'); await page.waitForTimeout(300); }
  await expect(page.locator('.tclean .twarn')).toHaveCount(1);
  await page.click('.tclean [data-x="tset"]'); await page.waitForTimeout(400);
  await expect(page.locator('#sheetLayer [data-sw="tbeg"]')).toHaveCount(0);
  await expect(page.locator('#sheetLayer .segcap')).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await melete.openTool('tuner');
  await page.waitForSelector('.tclean', { timeout: 10_000 });
  await expect(page.locator('.tclean .twarn')).toHaveCount(0);
  expect(errors).toEqual([]);
});
