// Занятие с песней открывается с набором (02.12.2026): окна — материалы и метроном; лента — метроном, материалы, медиатека; даже при старой сохранённой ленте
import { test, expect } from './melete.js';
test('песня открывается с материалами, метрономом и медиатекой — и при старой сохранённой ленте', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { dockPins: ['notes', 'metro'] }, songs: [{ id: 's1', title: 'Песня', notes: 'Am F C G', created: Date.now(), createdAt: Date.now() }] });
  await page.evaluate(() => { window.__melete.device.wsMap = { 'song:s1': { layout: 'F', panes: ['tuner', 'metro', 'notes', 'audio'], focus: 0, sub: {}, ratio: 0.5 } }; });
  await page.evaluate(() => window.__melete.startSession('song', 's1')); await page.waitForTimeout(1200);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1); // текст и аккорды
  await expect(page.locator('.session .pane[data-group="metro"]')).toHaveCount(1); // метроном
  await expect(page.locator('#tpills [data-dk="mats"]')).toHaveCount(1); // материалы в ленте
  await expect(page.locator('#tpills [data-pill="metro"]')).toHaveCount(1);
  await expect(page.locator('#tpills [data-pill="audio"]')).toHaveCount(1); // медиатека
  expect(await page.evaluate(() => window.__melete.store.state.settings.dockPins)).toEqual(['metro', '@mats', 'audio', 'voice']);
  expect(errors).toEqual([]);
});
