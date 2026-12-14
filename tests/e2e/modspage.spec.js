// Настройки: «Инструменты и режимы» (14.12.2026, разбор экранов) — одна страница вместо «Модули и функции» + вложенной «Модули и инструменты»:
// режимы («Только инструменты», церковный) и переключатели инструментов сразу на ней; «Звук» без дорожек (они — в «Связи»)
import { test, expect } from './melete.js';

test('инструменты и режимы: переключатели прямо на странице, назад — в корень; звук без «Дорожки автоматически»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('#panelLayer [data-pp="feat"]'); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer [data-pp="mods"]')).toHaveCount(0); // вложенной страницы больше нет
  expect(await page.locator('#panelLayer [data-feat]').count()).toBeGreaterThan(8);
  await expect(page.locator('#panelLayer [data-psw="toolsOnly"]')).toHaveCount(1);
  await expect(page.locator('#panelLayer [data-psw="church"]')).toHaveCount(1);
  const row = await page.locator('#panelLayer .modsp .cell').first().boundingBox();
  expect(row.height).toBeLessThan(62); // плотные строки
  await page.click('#panelLayer .navrow [data-pp="root"]'); await page.waitForTimeout(400);
  await expect(page.locator('#panelLayer [data-pp="feat"]')).toBeVisible();
  await page.click('#panelLayer [data-pp="sound"]'); await page.waitForTimeout(500);
  await expect(page.locator('#panelLayer [data-seg="autostems"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
