// «Табы гитары» (docs/tabcam.md): видео из медиатеки → ноты → партия «С игры» → лента поверх видео и правка в «Нотах».
// Модель струн в репозитории не лежит: без неё табы всё равно снимаются (по удобству руки), это здесь и проверяется;
// TAB_VIDEO — свой файл для ручной проверки с моделью (npm run models)
import { test, expect } from './melete.js';

const VIDEO = process.env.TAB_VIDEO || new URL('./files/pluck.webm', import.meta.url).pathname;

test('табы с видео: снять, лента, открыть', async ({ page, melete, errors }) => {
  test.setTimeout(240_000);
  await melete.open({ settings: { upOk: 2 } });
  await melete.free('F', ['audio']); await page.waitForTimeout(1200);
  const fc = page.waitForEvent('filechooser'); await page.locator('.session [data-x="aadd"]').first().click(); await (await fc).setFiles([VIDEO]);
  await page.waitForTimeout(1800);
  await page.locator('[data-x="mlmenu"]').first().dispatchEvent('click');
  await page.locator('[data-m="tabs"]').click();
  await expect(page.locator('[data-tb="look"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-tb="go"]').click();
  await expect(page.locator('[data-tb="open"]')).toBeVisible({ timeout: 200_000 });
  await page.screenshot({ path: 'test-results/tabs-sheet.png' });
  const rec = await page.evaluate(() => { const M = window.__melete; const r = M.files.list('tab').find((x) => x.fromRec); return { n: r.live.raw.length, ok: r.live.raw.every((x) => x.s >= 1 && x.s <= 6 && x.f >= 0 && x.at != null), raw: r.live.raw, part: r.live }; });
  if (process.env.TAB_VIDEO) { const L = await page.evaluate(async () => { const m = await import('/src/core/log.js'); return (m.logText ? m.logText() : JSON.stringify(m.entries ? m.entries() : '')).split('\n').filter((l) => /табы|ноты/.test(l)).join('\n'); }); console.log(L); (await import('node:fs')).writeFileSync('test-results/part.json', JSON.stringify(rec.part)); }
  expect(rec.n).toBeGreaterThan(3);
  expect(rec.ok).toBe(true);
  // лента: плеер с этим видео открыт — полоса поверх картинки; выключатель её убирает
  await page.locator('.sheet .snav .back, .sheet [data-close]').first().click().catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.locator('[data-x="aload"], .mlmain').first().click(); await page.waitForTimeout(1200);
  const mini = page.locator('[data-x="mlopen"]'); if (await mini.isVisible().catch(() => false)) await mini.click();
  await expect(page.locator('.vidbox .tablane')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/tabs-lane.png' });
  expect(errors).toEqual([]);
});
