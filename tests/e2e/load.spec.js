// Сцена под нагрузкой: метроном и пэды в двух окнах одной сессии (с 29.11.2026 окон не больше двух) — без ошибок, кадры ровные.
import { test, expect } from './melete.js';

test('два звучащих инструмента сразу: без ошибок', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('HH', ['metro', 'drone']);
  await melete.click('[data-s="metro"]');
  await page.waitForTimeout(600);
  const f = await melete.frames(90);
  expect(f.p95).toBeLessThan(40);
  // уход в фон и обратно — звук и окна живы
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(500);
  await expect(page.locator('.session .pane')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('лента: закреплённые инструменты и «Ещё»; в свободной сессии нет тренажёров; студия в половине — только в «Ещё» притушена', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.free('HH', ['metro', 'drone']);
  // без песни: метроном, материалы (без песни — сразу библиотека), медиатека, диктофон и «Ещё» — лента по умолчанию с 30.11–02.12.2026
  expect(await page.evaluate(() => [...document.querySelectorAll('#tpills .tb')].map((b) => b.dataset.pill || b.dataset.dk))).toEqual(['metro', 'mats', 'audio', 'voice', 'more']);
  await melete.click('#tpills [data-dk="more"]'); await page.waitForTimeout(500);
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.mtile')].map((b) => b.dataset.mg));
  expect(tiles).toContain('piano'); expect(tiles).toContain('tuner');
  expect(tiles).not.toContain('studio'); // студия не для занятия — в «Ещё» её нет (слово автора 30.11.2026, SESSION_HIDE; redesign.spec) (20.12.2026)
  expect(tiles).not.toContain('ear'); // тренажёр в свободной сессии не нужен
  // плитка открывает инструмент в окне в фокусе
  await page.evaluate(() => document.querySelector('.mtile[data-mg="piano"]').click()); await page.waitForTimeout(900);
  expect(await page.evaluate(() => !!document.querySelector('.session .pane [data-tool="piano"], .session .pane.toolhost[data-group="piano"], .session .pane[data-group="piano"]'))).toBe(true);
  expect(errors).toEqual([]);
});
