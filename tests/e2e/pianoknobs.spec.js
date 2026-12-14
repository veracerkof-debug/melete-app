// Пианино и лупер (разбор экранов, 14.12.2026): ручки на экране — видимым тумблером в шторке «Звук», «Звук» не пропадает;
// значок вида лупера — текущий вид
import { test, expect } from './melete.js';

test('пианино: тумблер «Ручки на экране» в шторке «Звук», выключить — тем же тумблером', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.openTool('piano');
  await page.waitForSelector('[data-x="psound"]', { timeout: 10_000 });
  await melete.click('[data-x="psound"]'); await page.waitForTimeout(400);
  await expect(page.locator('.synsheet [data-sw="pknobs"]')).toHaveCount(1);
  await page.click('.synsheet label:has([data-sw="pknobs"])'); await page.waitForTimeout(700);
  await expect(page.locator('.psyn')).toHaveCount(1);
  await expect(page.locator('[data-x="psound"]')).toHaveAttribute('aria-pressed', 'true'); // кнопка осталась: панель есть чем выключить
  await melete.click('[data-x="psound"]'); await page.waitForTimeout(400);
  await page.click('.synsheet label:has([data-sw="pknobs"])'); await page.waitForTimeout(700);
  await expect(page.locator('.psyn')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('лупер: значок вида — текущий вид', async ({ page, melete, errors }) => {
  await melete.open({ tools: { looper: { metro: false, view: 'ring' } } });
  await melete.free('F', ['looper']);
  await expect(page.locator('[data-x="view"]').first()).toHaveAttribute('aria-label', 'Вид: кольцо');
  await melete.click('[data-x="view"]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-x="view"]').first()).toHaveAttribute('aria-label', 'Вид: катушки');
  expect(errors).toEqual([]);
});
