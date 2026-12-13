// Библия: сноски и пояснения из модуля MyBible (13.12.2026) и один ряд навигации на экране чтения.
// Модуль собирается в тесте (sql.js): стих 1 — метка [146], текст лежит в таблице footnotes самого модуля; стих 2 — текст сноски
// внутри стиха <f>[147] …</f>; стих 3 — метка [148] без текста нигде.
import { test, expect } from './melete.js';
import { openNrt, closeSheet } from './biblemod.js';

test('Библия: нажатие на сноску показывает её текст — из модуля, из самого стиха; без текста — понятное сообщение', async ({ page, melete, errors }) => {
  await openNrt(page, melete);
  await expect(page.locator('.bv[data-v="1"] sup.bfn')).toHaveAttribute('aria-label', /146/); // метки видны и подписаны
  const box = await page.locator('.bv[data-v="1"] sup.bfn').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.sheet .bartb')).toContainText('Букв.: «сказал им»'); // (б) таблица самого модуля
  await closeSheet(page);
  await page.locator('.bv[data-v="2"] sup.bfn').click(); // (а) текст внутри стиха, с курсивом
  await expect(page.locator('.sheet .bartb')).toContainText('воссели');
  await expect(page.locator('.sheet .bartb i, .sheet .bartb em')).toHaveCount(1);
  await closeSheet(page);
  await page.locator('.bv[data-v="3"] sup.bfn').click(); // нигде нет текста
  await expect(page.locator('.toast')).toContainText(/нет текста этой сноски/i);
  await expect(page.locator('.toast')).not.toContainText('нет модуля сносок');
  expect(errors).toEqual([]);
});

test('Библия: на экране чтения нет нижних вкладок, остаётся полоса Библии; выход возвращает вкладки', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { church: true } });
  await expect(page.locator('.tabbar')).toBeVisible();
  await melete.click('#main [data-act="bible"]'); await page.waitForTimeout(700);
  await page.waitForSelector('.bwrap .bv', { timeout: 15_000 });
  await expect(page.locator('.tabbar')).toBeHidden();
  await expect(page.locator('.bwrap .bbar')).toBeVisible();
  const bar = await page.locator('.bwrap .bbar').boundingBox();
  expect(bar.y + bar.height).toBeGreaterThan(844 - 4); // полоса Библии — у самого низа (вкладок под ней нет)
  const tx = await page.locator('.btext').boundingBox();
  expect(tx.y + tx.height).toBeGreaterThan(844 - 4); // текст получил освободившееся место
  const ex = await page.locator('.bbar [data-x="bexit"]').boundingBox();
  expect(ex.width).toBeGreaterThanOrEqual(40); expect(ex.height).toBeGreaterThanOrEqual(40);
  await page.click('.bbar [data-x="bexit"]'); await page.waitForTimeout(600);
  await expect(page.locator('.tabbar')).toBeVisible();
  await expect(page.locator('.bwrap')).toHaveCount(0);
  // и «назад» (Android) выводит так же
  await melete.click('#main [data-act="bible"]'); await page.waitForTimeout(700);
  await expect(page.locator('.tabbar')).toBeHidden();
  await page.evaluate(async () => { (await import('/src/core/back.js')).backStep(window.__melete); });
  await page.waitForTimeout(600);
  await expect(page.locator('.tabbar')).toBeVisible();
  expect(errors).toEqual([]);
});
