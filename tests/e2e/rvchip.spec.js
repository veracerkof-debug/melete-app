// «Повторить» в списке песен — компактная плашка в строке, а не растянутая метка поверх названия (исправлено 01.12.2026: класс совпадал с меткой расписания)
import { test, expect } from './melete.js';
test('песни: пометка «Повторить» не наползает на название', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const old = Date.now() - 40 * 86400000;
  const songs = [{ id: 'q0', title: 'Давняя песня', masteryPct: 100, mastery: 5, created: old, updatedAt: old }];
  const sessions = [{ id: 'z0', songId: 'q0', start: old, end: old + 1200000, dur: 1200, tool: 'free', verified: true }];
  await melete.open({ songs, sessions });
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tab="library"], [data-go="library"]')][0]; b && b.click(); });
  await page.waitForTimeout(600);
  const mark = page.locator('button.stile3 .rvchip');
  if (await mark.count()) {
    const t = await page.locator('button.stile3 .ttl, button.stile3 b').first().boundingBox(), m = await mark.boundingBox();
    expect(m.width).toBeLessThan(200); // плашка, а не полоса на всю ширину
    expect(await mark.evaluate((e) => getComputedStyle(e).position)).not.toBe('absolute');
    expect(t).toBeTruthy();
  }
  expect(await page.locator('button.stile3 .rvmark').count()).toBe(0);
  expect(errors).toEqual([]);
});
