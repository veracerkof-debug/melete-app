// Экран занятия (29.11.2026): лента из пяти значков, «Материалы» на песне и в занятии, мини-полоса, «Ещё»
import { test, expect } from './melete.js';

const song = { id: 's1', title: 'Ученик Христа', artist: '', notes: 'КУПЛЕТ\nAm F\n\nПРИПЕВ\nC G', created: Date.now(), createdAt: Date.now(), difficulty: 3 };
async function toSong(page, melete) {
  await melete.open({ songs: [song] });
  await page.evaluate(() => [...document.querySelectorAll('[data-tab="library"]')][0]?.click());
  await page.waitForTimeout(500);
  await page.locator('button.stile3').first().click(); await page.waitForTimeout(500);
}

test('экран песни: «Материалы» одним списком; строка открывает занятие с материалом', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await toSong(page, melete);
  await expect(page.locator('.ttl2')).toHaveText('Материалы');
  await expect(page.locator('.matrow')).toHaveCount(1); // текст; файлов нет
  await page.locator('.matrow[data-mat-i="0"]').click(); await page.waitForTimeout(1200);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('занятие с песней: лента — метроном, «Материалы», медиатека, слова и аккорды, «Ещё»; шторка «Материалы»; мини-полоса при свёрнутом занятии', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await toSong(page, melete);
  await page.locator('[data-play]').first().click(); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => [...document.querySelectorAll('#tpills .tb')].map((b) => b.dataset.pill || b.dataset.dk))).toEqual(['metro', 'mats', 'audio', 'notes', 'more']);
  await melete.click('#tpills [data-dk="mats"]'); await page.waitForTimeout(500);
  await expect(page.locator('#sheetLayer .matrow')).toHaveCount(1);
  await page.locator('#sheetLayer .matrow').first().click(); await page.waitForTimeout(900);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1);
  // свернуть — над вкладками полоса возврата
  await melete.click('[data-s="hide"]'); await page.waitForTimeout(1500);
  await expect(page.locator('.minibar')).toBeVisible();
  await page.locator('.minibar').click(); await page.waitForTimeout(700);
  await expect(page.locator('.session')).toBeVisible();
  expect(errors).toEqual([]);
});

test('закрепить инструмент: удержание плитки в «Ещё» — в ленту; убрать — удержанием значка', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['metro']);
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  await melete.hold('.mtile[data-mg="piano"]', 700); await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  const pins = await page.evaluate(() => [...document.querySelectorAll('#tpills .tb[data-pill]')].map((b) => b.dataset.pill));
  expect(pins).toContain('piano');
  expect(pins.length).toBe(3);
  expect(errors).toEqual([]);
});

test('«Ещё»: значок на плитке ставит в ленту; нет глайдера, тренажёра, студии; тюнер — плавающая кнопка', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['metro']);
  await expect(page.locator('.tunefab')).toHaveCount(1);
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  for (const g of ['glider', 'ear', 'studio', 'tuner']) await expect(page.locator('.mtile[data-mg="' + g + '"]')).toHaveCount(0);
  await page.locator('.mtile[data-mg="piano"] [data-pin]').click(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  const pins = await page.evaluate(() => [...document.querySelectorAll('#tpills .tb[data-pill]')].map((b) => b.dataset.pill));
  expect(pins).toContain('piano');
  await page.locator('.tunefab').click(); await page.waitForTimeout(600);
  await expect(page.locator('.tunehost')).toHaveCount(1);
  expect(errors).toEqual([]);
});
