// Тюнер и метроном (разбор экранов, 14.12.2026): подсказка про колки — один раз; в настройках тюнера нет дубля «Режим новичка»;
import { test, expect } from './melete.js';

// плашка режимов метронома — на колесе (PR «Плеер и метроном», 15.12.2026 перенесён на новый main): проверка — playermetro.spec.js

test('тюнер: подсказка про колки один раз, в настройках нет «Режим новичка»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.openTool('tuner');
  await page.waitForSelector('.tclean, .tbeg', { timeout: 10_000 });
  test.skip(!(await page.locator('.tclean [data-x="tmode"]').count()), 'нет переключателя режима (уровень новичка или профи)');
  if (await page.locator('.tclean [data-x="tmode"][data-v="beg"][aria-pressed="false"]').count()) { await page.click('.tclean [data-x="tmode"][data-v="beg"]'); await page.waitForTimeout(300); }
  await expect(page.locator('.tclean .twarn')).toHaveCount(1);
  // своя ⚙ тюнера в отдельном окне спрятана (gearHide), настройки — ⚙ в шапке окна (14.12.2026) — 20.12.2026
  await page.click('.tview .tvhd [data-tv="cog"]'); await page.waitForTimeout(400);
  await expect(page.locator('#sheetLayer [data-sw="tbeg"]')).toHaveCount(0);
  await expect(page.locator('#sheetLayer .segcap')).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await melete.openTool('tuner');
  await page.waitForSelector('.tclean', { timeout: 10_000 });
  await expect(page.locator('.tclean .twarn')).toHaveCount(0);
  expect(errors).toEqual([]);
});
