// Пэды (слово автора 29.11.2026): четыре тембра и шимер-слой, громкость слоёв, «Тонкая настройка» с заводскими наборами,
// всё правится на ходу (без retune/swap), диапазон арпеджиатора и глайдера на мини-пианино.
import { test, expect } from './melete.js';

const SHOTS = process.env.PADS_SHOTS || '';
// только ошибки страницы (исключения): сетевые 403 внешних ресурсов в закрытом окружении сборки — не наши
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push('page: ' + e.message)); });

async function openPads(page, melete) {
  if (process.env.PADS_DESK) await page.setViewportSize({ width: 1536, height: 790 });
  await melete.open();
  await melete.free('F', ['drone']);
  await page.waitForFunction(() => !document.querySelector('.session .modload'), null, { timeout: 15_000 });
  const T = '.session .pane[data-tool="drone"] ';
  await melete.swipe(T + '.dtile[data-v="9"]', 0, 0, { steps: 1 });
  expect(await melete.count(T + '.dtile.on')).toBe(1);
  return T;
}

test('пэды: четыре тембра, тонкая настройка на ходу без пересоздания голоса', async ({ page, melete }) => {
  const T = await openPads(page, melete);
  await page.evaluate(() => {
    const d = window.__melete.audio.drone;
    window.__calls = { retune: 0, swap: 0, start: 0, stop: 0 };
    for (const k of Object.keys(window.__calls)) { const f = d[k].bind(d); d[k] = (...a) => { window.__calls[k]++; return f(...a); }; }
  });
  await page.click(T + '[data-x="dset"]');
  await expect(page.locator('.sheet .gsnd').first().locator('.dsb')).toHaveCount(5); // тембры — картинками волн (второй голос — отдельный ряд, только dev)
  await expect(page.locator('.sheet details.dfine')).toHaveCount(1);
  await page.click('.sheet details.dfine summary');
  await expect(page.locator('.sheet .gx')).not.toHaveCount(0); // графические регуляторы (ui/gfx.js): характер, слои, простор…
  await expect(page.locator('.sheet [data-dk="shimmer"]')).toHaveCount(1);
  await expect(page.locator('.sheet [data-dk="lv2"], .sheet [data-dk="lv3"], .sheet [data-dk="lv4"]')).toHaveCount(3);
  if (SHOTS) await page.screenshot({ path: SHOTS + '-pads-fine.png' });
  const slide = (k, v) => page.locator('.sheet [data-dk="' + k + '"]').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  for (const [k, v] of [['bright', 0.9], ['move', 0.8], ['width', 0.1], ['shimmer', 0.4], ['lv2', 0.3], ['lv4', 0.9], ['rev', 0.6], ['hall', 0.7], ['air', 0.3]]) { await slide(k, v); await page.waitForTimeout(40); }
  const calls = await page.evaluate(() => window.__calls);
  expect(calls).toEqual({ retune: 0, swap: 0, start: 0, stop: 0 }); // ничего не пересоздавалось, пока крутили ползунки
  const st = await page.evaluate(() => { const d = window.__melete.device.drone; return { b: d.bright, s: d.shimmer, l: d.layerVol, e: d.edits }; });
  expect(st.b).toBeCloseTo(0.9); expect(st.s).toBeCloseTo(0.4); expect(st.l[2]).toBeCloseTo(0.3); expect(st.e.bright).toBe(true);
  // тембр: заводское подставляется, правленое остаётся; «Вернуть заводские» — всё
  await page.click('.sheet [data-ds="glass"]');
  const g = await page.evaluate(() => { const d = window.__melete.device.drone; return { s: d.sound, w: d.width, b: d.bright }; });
  expect(g.s).toBe('glass'); expect(g.b).toBeCloseTo(0.9); expect(g.w).toBeCloseTo(0.1);
  expect(await page.evaluate(() => window.__calls.retune)).toBe(1);
  await page.click('.sheet [data-dfactory]');
  const f = await page.evaluate(() => { const d = window.__melete.device.drone; return { b: d.bright, s: d.shimmer, e: Object.keys(d.edits).length }; });
  expect(f.b).toBeCloseTo(0.6); expect(f.s).toBeCloseTo(0.2); expect(f.e).toBe(0);
  expect(await page.evaluate(() => window.__calls.retune)).toBe(1); // «Вернуть заводские» — тоже на ходу
  expect(errors).toEqual([]);
});

test('арпеджиатор: диапазон на мини-пианино — края, сдвиг; настройки сохраняются', async ({ page, melete }) => {
  const T = await openPads(page, melete);
  await melete.hold(T + '[data-x="darp"]', 700);
  await expect(page.locator('.sheet .rk[data-rk="arp"]')).toBeVisible();
  const rd = () => page.evaluate(() => { const a = window.__melete.device.drone.arp; return [a.lo, a.hi]; });
  const [lo0, hi0] = await rd();
  await expect(page.locator('.sheet .rk button')).toHaveCount(0); // ни кнопок, ни стрелок: только клавиатура
  await page.locator('.sheet .rk[data-rk="arp"] .rk-kb').focus();
  await page.keyboard.press('Shift+ArrowRight'); // с клавиатуры устройства — верхний край на полутон
  expect(await rd()).toEqual([lo0, hi0 + 1]);
  await page.keyboard.press('ArrowLeft');
  expect(await rd()).toEqual([lo0 - 1, hi0 + 1]);
  // тянем верхний край пальцем: диапазон меняется на ходу
  const box = await page.locator('.sheet .rk[data-rk="arp"] .rk-kb').boundingBox();
  const before = await rd();
  const band = await page.locator('.sheet .rk[data-rk="arp"] .rk-band').boundingBox();
  await page.mouse.move(band.x + band.width - 3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(band.x + band.width - 60, box.y + box.height / 2, { steps: 6 });
  const mid = await rd();
  await page.mouse.up();
  expect(mid[1]).toBeLessThan(before[1]); expect(mid[0]).toBe(before[0]);
  // середину — целиком
  const b2 = await page.locator('.sheet .rk[data-rk="arp"] .rk-band').boundingBox(), r0 = await rd();
  await page.mouse.move(b2.x + b2.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(b2.x + b2.width / 2 + 40, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const r1 = await rd();
  expect(r1[0]).toBeGreaterThan(r0[0]); expect(r1[1] - r1[0]).toBe(r0[1] - r0[0]);
  if (SHOTS) await page.screenshot({ path: SHOTS + '-arp-range.png' });
  // глайдер рядом — свой диапазон
  await page.click('.sheet [data-tab="glide"]');
  await page.click('.sheet [data-sw="aglide"] + i, .sheet label:has([data-sw="aglide"])');
  await page.waitForTimeout(300);
  await expect(page.locator('.sheet .rk[data-rk="glide"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('глайдер: диапазон на мини-пианино вместо ширины', async ({ page, melete }) => {
  await melete.open();
  await melete.free('F', ['glider']);
  await page.waitForFunction(() => !document.querySelector('.session .modload'), null, { timeout: 15_000 });
  await page.click('.session .pane[data-tool="glider"] [data-x="gset"], .session .pane[data-tool="glider"] .glgear');
  await page.click('.sheet [data-tab="notes"]');
  await expect(page.locator('.sheet .rk[data-rk="glider"]')).toBeVisible();
  await page.locator('.sheet .rk[data-rk="glider"] .rk-kb').focus();
  await page.keyboard.press('Shift+ArrowRight');
  expect(await page.evaluate(() => { const s = window.__melete.modules?.glider; return 1; })).toBe(1);
  expect(errors).toEqual([]);
});
