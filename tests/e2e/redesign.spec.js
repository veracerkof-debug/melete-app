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

test('занятие с песней: лента по умолчанию — метроном, ноты, медиатека, «Ещё»; «Материалы» — в «Ещё»; шторка «Материалы»; мини-полоса при свёрнутом занятии', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await toSong(page, melete);
  await page.locator('[data-play]').first().click(); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => [...document.querySelectorAll('#tpills .tb')].map((b) => b.dataset.pill || b.dataset.dk))).toEqual(['metro', 'audio', 'notes', 'theory', 'more']);
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  await page.locator('.mtile[data-mg="@mats"] [data-pin]').click(); await page.waitForTimeout(300); // «Материалы» — такой же значок, ставится на ленту
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => [...document.querySelectorAll('#tpills .tb')].map((b) => b.dataset.pill || b.dataset.dk))).toEqual(['metro', 'audio', 'notes', 'theory', 'mats', 'more']);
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

test('лента в «Ещё»: удержать плитку и перенести на ленту — закрепить; значок ленты вниз — убрать; у песни своя лента', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['metro']);
  const pins = () => page.evaluate(() => [...document.querySelectorAll('#tpills .tb[data-pill]')].map((b) => b.dataset.pill));
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  const box = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.waitForTimeout(700);
    await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
  };
  const before = await pins();
  await drag(await box('.mtile[data-mg="piano"]'), await box('.mrib'));
  expect(await pins()).toContain('piano');
  expect((await pins()).length).toBe(before.length + 1);
  await page.waitForTimeout(600);
  const f = await box('.mrslot[data-rs="piano"]'), g = await box('.mgrid');
  await drag(f, g);
  expect(await pins()).not.toContain('piano');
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
