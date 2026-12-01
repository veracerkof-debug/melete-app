// Категории песен — таблетками на виду (02.12.2026): под поиском в списке и в окне правки песни
import { test, expect } from './melete.js';
const lib = { cats: [{ id: 'c1', name: 'Церковь', color: '#567198', text: '' }, { id: 'c2', name: 'Работа', color: '#9C7242', text: '' }, { id: 'c3', name: 'Пусто', color: '#5F8568', text: '' }], genres: [], tags: [] };
test('песни: категории таблетками — фильтр одним касанием, в правке выбор на виду', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const mk = (id, title, cat) => ({ id, title, cat, created: Date.now(), createdAt: Date.now() });
  await melete.open({ settings: { lib }, songs: [mk('a', 'Альфа', 'c1'), mk('b', 'Бета', 'c1'), mk('c', 'Гамма', 'c2'), mk('d', 'Дельта', null)] });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(600);
  await expect(page.locator('button.stile3')).toHaveCount(4);
  await expect(page.locator('.catrow .catp')).toHaveCount(4); // Все, Церковь, Работа, Без категории (пустая «Пусто» не показывается)
  await page.locator('.catp', { hasText: 'Церковь' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('button.stile3')).toHaveCount(2);
  await page.locator('.catp', { hasText: 'Церковь' }).click(); await page.waitForTimeout(300); // повторное касание — снова все
  await expect(page.locator('button.stile3')).toHaveCount(4);
  // правка: категория на виду, вне «Ещё»
  const b = await page.locator('button.stile3', { hasText: 'Дельта' }).boundingBox();
  await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(500);
  await expect(page.locator('#sheetLayer .pickline [data-pv="c2"]')).toBeVisible();
  await page.locator('#sheetLayer .pickline [data-pv="c2"]').click();
  await page.locator('#sheetLayer [data-sfsave], #sheetLayer button:has-text("Готово")').first().click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).songs.find((s) => s.id === 'd').cat)).toBe('c2');
  expect(errors).toEqual([]);
});
