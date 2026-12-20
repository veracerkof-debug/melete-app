// «Сначала починить» (разбор экранов 14.12.2026): календарь открывается, «Сделать вкладкой» больше не прячет инструмент
import { test, expect } from './melete.js';

test('календарь: открывается из «Сет-листов» и переходом, а не подменяется главной', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await page.evaluate(() => window.__melete.go('calendar')); await page.waitForTimeout(600);
  await expect(page.locator('.calhd')).toBeVisible(); // раньше go() подменял экран без вкладки первой вкладкой
  await melete.tab('library'); await page.waitForTimeout(500);
  await page.click('[data-seg="lseg"] [data-v="sets"]'); await page.waitForTimeout(800); // сет-листы — сегмент экрана «Песни» (14.12.2026)
  await page.locator('.slinline [data-slcal]').click(); await page.waitForTimeout(700);
  await expect(page.locator('.calhd')).toBeVisible();
  expect(errors).toEqual([]);
});

test('инструмент: в меню удержания нет «Сделать вкладкой»; сделанные вкладкой вернулись в «Инструменты»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { tabMods: ['metro'], tabModsBack: false } }); // первая загрузка уже отметила шаг tabModsBack — снимаем отметку, чтобы шаг прошёл (20.12.2026)
  await melete.tab('tools'); await page.waitForTimeout(700);
  await expect(page.locator('.tgrid [data-open-tool="metro"]')).toHaveCount(1); // разовый шаг tabModsBack
  expect(await page.evaluate(() => window.__melete.store.state.settings.tabMods)).toEqual([]);
  await melete.hold('.tgrid [data-open-tool="metro"]', 700); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Сделать вкладкой' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
