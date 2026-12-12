// Занятие с песней открывается с набором (02.12.2026): окна — материалы и метроном; лента — метроном, материалы, медиатека; даже при старой сохранённой ленте
import { test, expect } from './melete.js';
test('песня открывается с материалами, метрономом и медиатекой — и при старой сохранённой ленте', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { dockPins: ['notes', 'metro'], sesDefV: undefined }, songs: [{ id: 's1', title: 'Песня', notes: 'Am F C G', created: Date.now(), createdAt: Date.now() }] });
  await page.evaluate(() => { window.__melete.device.wsMap = { 'song:s1': { layout: 'F', panes: ['tuner', 'metro', 'notes', 'audio'], focus: 0, sub: {}, ratio: 0.5 } }; });
  await page.evaluate(() => window.__melete.startSession('song', 's1')); await page.waitForTimeout(1200);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1); // текст и аккорды
  await expect(page.locator('.session .pane[data-group="metro"]')).toHaveCount(0); // метроном не занимает половину: текст один, на весь экран (10.12.2026)
  await expect(page.locator('#tpills [data-dk="mats"]')).toHaveCount(1); // материалы в ленте
  await expect(page.locator('#tpills [data-pill="metro"]')).toHaveCount(1);
  await expect(page.locator('#tpills [data-pill="audio"]')).toHaveCount(1); // медиатека
  expect(await page.evaluate(() => window.__melete.store.state.settings.dockPins)).toEqual(['metro', '@mats', 'audio', 'voice']);
  expect(errors).toEqual([]);
});

// слово автора 10.12.2026: «до сих пор песни открываются наполовину текст, наполовину метроном» — старые раскладки «пополам» заменяются текстом на весь экран, своя остаётся
test('старая раскладка «текст + метроном пополам» → текст на весь экран; своя раскладка не трогается', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { sesDefV: 1 }, songs: [
    { id: 's1', title: 'Песня 1', notes: 'Am F C G', created: Date.now(), createdAt: Date.now() },
    { id: 's2', title: 'Песня 2', notes: 'Em D C G', created: Date.now(), createdAt: Date.now() },
  ] });
  await page.evaluate(() => { window.__melete.device.wsMap = {
    'song:s1': { layout: 'HH', panes: ['notes', 'metro', 'audio', 'tuner'], focus: 0, sub: {}, ratio: 0.6 },
    'song:s2': { layout: 'HH', panes: ['tuner', 'piano', 'notes', 'metro'], focus: 0, sub: {}, ratio: 0.5 } }; });
  await page.evaluate(() => window.__melete.startSession('song', 's1')); await page.waitForTimeout(1200);
  await expect(page.locator('.session .pane[data-group="notes"]')).toHaveCount(1);
  await expect(page.locator('.session .pane[data-group="metro"]')).toHaveCount(0);
  await page.evaluate(() => window.__melete.endSession && window.__melete.endSession());
  expect(await page.evaluate(() => Object.keys(window.__melete.device.wsMap))).toEqual(expect.arrayContaining(['song:s2']));
  expect(errors).toEqual([]);
});
