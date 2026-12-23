// Теги вместо категорий (макет «Библиотека песен», 14.12.2026): старые категории переезжают в теги один раз, сверху — полоса чипов,
// у карточки — цвет края, повторное касание чипа снимает фильтр; в правке теги на виду.
import { test, expect } from './melete.js';
const lib = { cats: [{ id: 'c1', name: 'Церковь', color: '#567198', text: '' }, { id: 'c2', name: 'Работа', color: '#9C7242', text: '' }, { id: 'c3', name: 'Пусто', color: '#5F8568', text: '' }], genres: [], tags: [] };
const openLib = async (page) => { await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); }); await page.waitForTimeout(600); };
test('песни: категории переехали в теги — чипы сверху, фильтр одним касанием, цвет края, в правке теги на виду', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const mk = (id, title, cat) => ({ id, title, cat, created: Date.now(), createdAt: Date.now() });
  await melete.open({ settings: { lib }, songs: [mk('a', 'Альфа', 'c1'), mk('b', 'Бета', 'c1'), mk('c', 'Гамма', 'c2'), mk('d', 'Дельта', null)] });
  await openLib(page);
  await expect(page.locator('button.stile3')).toHaveCount(4);
  // «Все», Церковь, Работа, «Без тега» (неиспользуемая категория «Пусто» тегом не стала); «Сет-листы» — сегмент над поиском с 14.12.2026
  await expect(page.locator('.slchips .slchip')).toHaveCount(4);
  await expect(page.locator('.slchips .slchip', { hasText: 'Пусто' })).toHaveCount(0);
  const db = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')));
  expect(db.songs.find((s) => s.id === 'a').cat).toBe('c1'); // категории не потеряны
  expect(db.settings.lib.cats.length).toBe(3);
  expect(db.settings.lib.tags.some((x) => x.name === 'Церковь')).toBe(true);
  // цвет точки тега (16.12.2026: точки вместо края): у песни с тегом — цвет тега, у песни без тега — нейтральный (скрыт)
  const edge = (title) => page.locator('button.stile3', { hasText: title }).locator('.sedge i').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await edge('Альфа')).toBe('rgb(86, 113, 152)');
  expect(await edge('Дельта')).not.toBe('rgb(86, 113, 152)');
  await page.locator('.slchip', { hasText: 'Церковь' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('button.stile3')).toHaveCount(2);
  await page.locator('.slchip', { hasText: 'Церковь' }).click(); await page.waitForTimeout(300); // повторное касание — снова все
  await expect(page.locator('button.stile3')).toHaveCount(4);
  await page.locator('.slchip', { hasText: 'Без тега' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('button.stile3')).toHaveCount(1);
  await page.locator('.slchip', { hasText: 'Без тега' }).click(); await page.waitForTimeout(300);
  // правка: теги на виду, вне «Ещё»
  const b = await page.locator('button.stile3', { hasText: 'Дельта' }).boundingBox();
  await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(500);
  // удержание песни — меню (14.12.2026), правка — пунктом «Изменить» (20.12.2026)
  await page.locator('.hmenu button', { hasText: 'Изменить' }).click(); await page.waitForTimeout(500);
  const tg = page.locator('#sheetLayer .pickline [data-pk="tags"] .lchip.pick', { hasText: 'Работа' });
  await expect(tg).toBeVisible();
  await tg.click();
  await page.locator('#sheetLayer [data-sfsave], #sheetLayer button:has-text("Готово")').first().click(); await page.waitForTimeout(500);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')));
  const work = after.settings.lib.tags.find((x) => x.name === 'Работа');
  expect(after.songs.find((s) => s.id === 'd').tags).toEqual([work.id]);
  // повторный запуск не возвращает снятое и не плодит теги
  await page.reload(); await page.waitForTimeout(800);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')));
  expect(again.settings.lib.tags.length).toBe(after.settings.lib.tags.length);
  expect(errors).toEqual([]);
});
