// Занятие после ухода с его экрана (02.12.2026): молчит, ничего не показывает; открытый из «Инструментов» инструмент прежнее занятие тихо завершает
import { test, expect } from './melete.js';
test('свёрнутое занятие: плашки и «Продолжить» нет; открытие инструмента завершает его без вопросов', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Песня', notes: 'Am F', created: Date.now(), createdAt: Date.now() }] });
  await page.evaluate(() => window.__melete.startSession('song', 's1')); await page.waitForTimeout(900);
  expect(await page.evaluate(() => !!window.__melete.active)).toBe(true);
  await page.evaluate(() => window.__melete.session.hide()); await page.waitForTimeout(1500);
  await expect(page.locator('.minibar')).toBeHidden();
  expect(await page.evaluate(() => !!window.__melete.active)).toBe(true); // занятие молча ждёт
  await page.evaluate(() => window.__melete.go('tools')); await page.waitForTimeout(600);
  await page.locator('[data-open-tool="tuner"]').first().click(); await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__melete.active)).toBeNull(); // прежнее занятие закончилось, ничего не спрашивая
  await expect(page.locator('#sheetLayer .sheet')).toHaveCount(0);
  expect(errors).toEqual([]);
});
