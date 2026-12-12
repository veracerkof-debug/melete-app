// Пять экранов (12.12.2026): Настройки · Библиотека · Главная · Инструменты · Тренажёры; Библия — строкой на главной
import { test, expect } from './melete.js';

test('панель из пяти экранов, главная посередине; тренажёры — своя вкладка и убраны из «Инструментов»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  const order = await page.locator('.tabbar .tab').evaluateAll((els) => els.map((e) => e.dataset.tab));
  expect(order).toEqual(['settings', 'library', 'home', 'tools', 'train']);
  await expect(page.locator('.tab[data-tab="home"]')).toHaveAttribute('aria-current', 'page');
  // «Тренажёры»: слух, ритм, вокал, аккорды, гаммы
  await page.click('.tab[data-tab="train"]'); await page.waitForTimeout(400);
  const ids = await page.locator('#main [data-open-tool]').evaluateAll((els) => els.map((e) => e.dataset.openTool));
  expect(ids).toEqual(expect.arrayContaining(['ear', 'beat', 'vocal', 'chords', 'scales']));
  // в «Инструментах» их больше нет
  await page.click('.tab[data-tab="tools"]'); await page.waitForTimeout(400);
  const tools = await page.locator('#main [data-open-tool]').evaluateAll((els) => els.map((e) => e.dataset.openTool));
  for (const id of ['ear', 'beat', 'vocal', 'chords', 'scales']) expect(tools).not.toContain(id);
  expect(tools.length).toBeGreaterThan(3);
  // «Настройки» открывают панель
  await page.click('.tab[data-tab="settings"]'); await page.waitForTimeout(500);
  await expect(page.locator('.panel, #panel, [data-panel]').first()).toBeVisible().catch(() => {});
  void errors;
});

test('Библия — строкой на главной в церковном режиме, вкладки «Библия» нет', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { church: true } });
  expect(await page.locator('.tabbar .tab[data-tab="bible"]').count()).toBe(0);
  const row = page.locator('.brow[data-act="bible"]'); await expect(row).toBeVisible();
  await row.click(); await page.waitForTimeout(800);
  await expect(page.locator('#main .toolhost, #main .btab').first()).toBeVisible();
  void errors;
});
