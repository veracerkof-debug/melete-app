// Блокнот (разбор экранов 14.12.2026): панель ввода видна только пока блок правится — в чтении страницы внизу её нет.
import { test, expect } from './melete.js';

const NOW = Date.now();

test('блокнот: панель ввода появляется по касанию блока и уходит со «скрыть клавиатуру»', async ({ page, melete, errors }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { notebook: { pages: [{ id: 'a', title: 'Сет', blocks: [{ id: 'ab', t: 'p', text: 'Первый куплет' }], createdAt: NOW - 1000, updatedAt: NOW - 1000 }] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="a"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nb')).not.toHaveAttribute('data-editing', '1');
  await expect(page.locator('.nbbar')).toBeHidden();
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nb')).toHaveAttribute('data-editing', '1');
  await expect(page.locator('.nbbar')).toBeVisible();
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(200);
  await expect(page.locator('.nbbar')).toBeHidden();
  expect(errors).toEqual([]);
});
