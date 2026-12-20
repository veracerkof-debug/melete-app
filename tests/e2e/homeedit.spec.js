// Правка главной (слово автора 14.11.2026): камень остаётся там, где живёт, — кольцом в плитке недели, а не отдельным
// блоком внизу; убрать — крестик на кольце, убранный лежит в «Убрано» и возвращается касанием.
import { test, expect } from './melete.js';

test('правка главной: камень — в плитке недели, крестик убирает, «Убрано» возвращает', async ({ page, melete, errors }) => {
  await melete.open();
  await page.waitForSelector('.hblk[data-hb="week"]');
  await expect(page.locator('.hblk[data-hb="week"] .hgstone')).toHaveCount(1);
  await melete.click('[data-act="homemore"]'); await page.locator('.hmenu button', { hasText: 'Правка экрана' }).click(); await page.waitForTimeout(400); // «⋯» в шапке → «Правка экрана» (14.12.2026; удержание открывает кольцо)
  await expect(page.locator('.hbedit')).toHaveCount(1);
  await expect(page.locator('.hblk[data-hb="league"]')).toHaveCount(0); // отдельного блока нет
  await expect(page.locator('.hblk[data-hb="week"] .hgstone')).toHaveCount(1); // камень на месте
  await page.locator('.hblk[data-hb="week"] .hbgx').click({ force: true }); // блоки в правке покачиваются
  await page.waitForTimeout(300);
  await expect(page.locator('.hblk[data-hb="week"] .hgstone')).toHaveCount(0);
  await expect(page.locator('.hbtray [data-hbe="show:league"]')).toHaveCount(1); // лежит в «Убрано»
  await page.locator('.hbtray [data-hbe="show:league"]').dispatchEvent('click'); // «Убрано» может лежать под нижней панелью — касание попало бы во вкладку
  await page.waitForTimeout(300);
  await expect(page.locator('.hblk[data-hb="week"] .hgstone')).toHaveCount(1); // вернулся в плитку
  void errors;
});

// «Поднять блок» (слово автора 30.11.2026): нажать блок — он поднимается, внизу панель «Убрать / размер / Готово»; блоки ничем не закрыты
test('правка главной: нажать блок — панель внизу; размер — числом в данных; «Как было» возвращает', async ({ page, melete, errors }) => {
  await melete.open({ settings: { firstHide: true } });
  await page.waitForSelector('.hblk[data-hb="week"]');
  await melete.click('[data-act="homemore"]'); await page.locator('.hmenu button', { hasText: 'Правка экрана' }).click(); await page.waitForTimeout(400); // карандаша .hedit нет — «⋯» → «Правка экрана» (14.12.2026; 20.12.2026)
  await expect(page.locator('.hbedit')).toHaveCount(1);
  await expect(page.locator('.hbctl, .hbgrip')).toHaveCount(0); // поверх блоков ничего нет
  await page.locator('.hblk[data-hb="week"]').click({ position: { x: 20, y: 8 } });
  await expect(page.locator('.hblk[data-hb="week"].hb-up')).toHaveCount(1);
  await expect(page.locator('.hbsheet')).toBeVisible();
  const h = () => page.locator('.hblk[data-hb="week"]').evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const h0 = await h();
  await page.locator('.hbsheet [data-hbe^="size-l"]').click(); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__melete.store.state.settings.home.size.week)).toBeGreaterThan(1.1);
  expect(await h()).toBeGreaterThan(h0 + 5);
  await page.locator('.hbedit [data-hbe="reset"]').click(); await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window.__melete.store.state.settings.home || {}).size || null)).toBeNull();
  // «Убрать» кладёт блок в «Убрано»
  await page.locator('.hblk[data-hb="start"]').dispatchEvent('click');
  await page.locator('.hbsheet [data-hbe^="hide:"]').dispatchEvent('click'); await page.waitForTimeout(300);
  await expect(page.locator('.hbtray [data-hbe="show:start"]')).toHaveCount(1);
  void errors;
});
