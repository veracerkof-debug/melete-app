// Окно инструмента и меню плитки (разбор экранов, 14.12.2026): шапка в одну строку, ⚙ с инструкцией, меню плитки из четырёх строк
import { test, expect } from './melete.js';

test('меню плитки: «Открыть», «В избранное», «Инструкция», «Скрыть» — без «Выключить» и «Левее/Правее»', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({});
  await melete.tab('tools'); await page.waitForTimeout(700);
  // первая плитка-инструмент (не страница «Песни»/«Календарь»): у страниц своё меню
  const id = await page.evaluate(() => [...document.querySelectorAll('.tgrid [data-open-tool]')].map((b) => b.dataset.openTool).find((x) => !['songs', 'calendar', 'library', 'notes', 'setlists'].includes(x)));
  await melete.hold('.tgrid [data-open-tool="' + id + '"]', 700); await page.waitForTimeout(300);
  await expect(page.locator('.hmenu')).toHaveCount(1);
  const labels = (await page.locator('.hmenu button').allInnerTexts()).map((s) => s.trim());
  expect(labels).toContain('Открыть');
  expect(labels).toContain('Инструкция');
  expect(labels).toContain('Скрыть');
  expect(labels.some((s) => /избранн/.test(s))).toBe(true);
  expect(labels.join('|')).not.toMatch(/Выключить|Левее|Правее/);
  expect(labels.length).toBe(4);
  expect(errors).toEqual([]);
});

test('окно инструмента: одна строка шапки, отделы в «Название ▾», ⚙ даёт инструкцию', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  // плитка «Тренажёров» открывает окно без списка отделов (opts.solo, 14.12.2026), поэтому «Слух ▾» проверяется входом не из
  // «Тренажёров» — как с главной или из веера (20.12.2026)
  await page.evaluate(async () => (await import('/src/core/screens/tools.js')).openToolView(window.__melete, 'ear', () => {}));
  await page.waitForTimeout(900);
  await expect(page.locator('.tview .tvgrpmenu')).toBeHidden();
  await expect(page.locator('.tview .tvhd [data-tv="grp"]')).toBeVisible();
  await page.locator('.tview [data-tv="cog"]').click(); await page.waitForTimeout(400);
  // ⚙ открывает шторку настроек слуха, последняя строка — «Инструкция» (ui.sheetTail, 14.12.2026)
  if (await page.locator('.sheet [data-sheet-tail]').count()) await page.locator('.sheet [data-sheet-tail]').click();
  await page.waitForTimeout(600);
  await expect(page.locator('.helpcard').first()).toBeVisible();
  expect(errors).toEqual([]);
});
