// «Песни» (разбор экранов 14.12.2026): сегмент «Песни | Сет-листы», строка поиска, «+» — меню, удержание песни — одно меню
import { test, expect } from './melete.js';

const songs = ['Агнец Божий', 'Великий Бог', 'Вот я пред Тобой'].map((n, i) => ({ id: 'n' + i, title: n, created: Date.now() }));
const hold = async (page, name) => { const b = await page.locator('button.stile3', { hasText: name }).boundingBox(); await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(400); };

test('песни: сегмент, поиск строкой, «+» и меню удержания', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { church: true } });
  await melete.tab('library'); await page.waitForTimeout(600);
  // шапка: без круглой кнопки поиска, строка поиска видна сразу; чипа «Сет-листы» среди тегов нет
  await expect(page.locator('[data-seg="lseg"] [data-v]')).toHaveCount(2);
  await expect(page.locator('[data-act="songsearch"]')).toHaveCount(0);
  await expect(page.locator('#main [data-input="q"]')).toBeVisible();
  await expect(page.locator('.slchips [data-act="setlists"]')).toHaveCount(0);
  await page.fill('#main [data-input="q"]', 'великий'); await page.waitForTimeout(500);
  await expect(page.locator('button.stile3')).toHaveCount(1);
  await page.click('[data-act="songsearchx"]'); await page.waitForTimeout(400);
  await expect(page.locator('button.stile3')).toHaveCount(3);
  // «+»: новая песня и импорт (церковный режим); импорта в «Виде списка» больше нет
  await page.click('[data-act="songadd"]'); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu button', { hasText: 'Новая песня' })).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Импорт из Holyrics' })).toHaveCount(1);
  await expect(page.locator('.hmenu button', { hasText: 'Из файла' })).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click('[data-act="songview"]'); await page.waitForSelector('#sheetLayer [data-sv="close"]');
  await expect(page.locator('#sheetLayer [data-sv="import"]')).toHaveCount(0);
  await page.click('#sheetLayer [data-sv="close"]'); await page.waitForTimeout(400);
  // удержание: одно меню вместо формы правки
  await hold(page, 'Великий Бог');
  await expect(page.locator('.hmenu')).toHaveCount(1);
  for (const label of ['Открыть страницу', 'Изменить', 'В сет-лист', 'Выбрать несколько', 'В архив', 'Удалить']) await expect(page.locator('.hmenu button', { hasText: label })).toHaveCount(1);
  await expect(page.locator('#sheetLayer .sheet')).toHaveCount(0);
  await page.locator('.hmenu button', { hasText: 'Открыть страницу' }).click(); await page.waitForTimeout(600);
  await expect(page.locator('#main button.stile3')).toHaveCount(0);
  await expect(page.locator('#main')).toContainText('Великий Бог');
  expect(errors).toEqual([]);
});

test('песни: сегмент «Сет-листы» показывает окно сет-листов прямо на экране, с календарём', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs });
  await melete.tab('library'); await page.waitForTimeout(600);
  await page.click('[data-act="songadd"]'); await page.waitForTimeout(500); // без церковного режима «+» сразу открывает новую песню
  await expect(page.locator('.hmenu')).toHaveCount(0);
  await expect(page.locator('#sheetLayer .sheet')).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.click('[data-seg="lseg"] [data-v="sets"]'); await page.waitForTimeout(800);
  await expect(page.locator('.slinline .slhtop')).toBeVisible();
  await expect(page.locator('.slinline [data-slcal]')).toHaveCount(1);
  await expect(page.locator('#main button.stile3')).toHaveCount(0);
  await expect(page.locator('#sheetLayer .sheet')).toHaveCount(0);
  await page.click('[data-seg="lseg"] [data-v="songs"]'); await page.waitForTimeout(500);
  await expect(page.locator('button.stile3')).toHaveCount(3);
  expect(errors).toEqual([]);
});
