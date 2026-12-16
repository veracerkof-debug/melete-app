// Микшер сбоку: только звучащие источники, сверху сводка (профиль, сцена, ЦП), без прокрутки (слово автора 29.11.2026)
import { test, expect } from './melete.js';
test('микшер: звучит дрон — в ленте он один, сводка на месте, лента не листается', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await melete.open();
  await melete.free('F', ['drone']);
  await page.waitForSelector('#mixd', { state: 'attached' });
  await page.evaluate(() => document.getElementById('mixd').classList.add('show'));
  await page.locator('.dtile').first().click(); await page.waitForTimeout(800); // дрон заиграл
  await page.locator('#mixd .mxh').dispatchEvent('pointerdown', { clientX: 380, pointerId: 1 }); await page.locator('#mixd .mxh').dispatchEvent('pointerup', { pointerId: 1 });
  await page.waitForTimeout(600);
  await expect(page.locator('#mixd .mxsum .mxc')).toHaveCount(3); // профиль, сцена, ЦП
  await expect(page.locator('#mixd .mxrow .mxf[data-k="drone"]')).toHaveCount(1); // звучит только дрон
  await expect(page.locator('#mixd .mxrow .mxf[data-k="metro"]')).toHaveCount(0); // метроном молчит — его нет в ленте
  await page.screenshot({ path: 'test-results/mixer-drone.png' });
  const r = await page.evaluate(() => { const p = document.querySelector('#mixd .mxp'); return { sw: p.scrollWidth, cw: p.clientWidth, right: p.getBoundingClientRect().right }; });
  expect(r.sw).toBeLessThanOrEqual(r.cw + 1);
  expect(r.right).toBeLessThanOrEqual(393.5);
});
