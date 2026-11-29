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

test('нижняя панель: инструмент, которому мало места в окне в фокусе, притушен', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.free('HH', ['metro', 'drone']);
  // студии нужен весь экран — в половине её значок притушен; пианино и дрону половины хватает
  await expect(page.locator('#tpills .tb[data-pill="studio"]')).toHaveClass(/small/);
  await expect(page.locator('#tpills .tb[data-pill="drone"]')).not.toHaveClass(/small/);
  await expect(page.locator('#tpills .tb[data-pill="piano"]')).not.toHaveClass(/small/);
  await melete.free('F', ['metro']);
  await expect(page.locator('#tpills .tb[data-pill="studio"]')).not.toHaveClass(/small/);
  expect(errors).toEqual([]);
});
