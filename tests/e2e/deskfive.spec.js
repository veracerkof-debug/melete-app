// Пять экранов на компьютере (12.12.2026): панель слева, те же пять вкладок; снимок для проверки глазами
import { test, expect } from './melete.js';
test('компьютер: пять вкладок, главная, тренажёры', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await melete.open();
  const order = await page.locator('.tabbar .tab').evaluateAll((els) => els.map((e) => e.dataset.tab));
  expect(order).toEqual(['settings', 'library', 'home', 'tools', 'train']);
  await page.screenshot({ path: 'test-results/desk-five-home.png' });
  await page.evaluate(() => document.documentElement.classList.add('desk'));
  await page.click('.tab[data-tab="train"]'); await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/desk-five-train.png' });
  void errors;
});
