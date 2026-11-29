// Эквалайзер шины (29.11.2026): «Просто» — три ручки, срезы, готовые настройки, «без эквалайзера»; «Профи» — точка на кривой.
// Звук меняется на каждое движение; двойное касание — в ноль; кривая перерисовывается. Скриншоты: test-results/eq-*.png
import { test, expect } from './melete.js';

const openFx = (page) => page.evaluate(async () => { const m = await import('/src/core/screens/fx.js'); m.openFx(window.__melete, 'piano'); });
const fxOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__melete.audio.mixer.fx('piano'))));
const shot = (page, el) => el.evaluate((c) => c.toDataURL());
const box = async (loc) => (await loc.boundingBox());

test('эквалайзер: «Просто» — ручка, двойное касание, срез, готовая настройка, без эквалайзера; «Профи» — точка и колесо', async ({ page, melete, errors }) => {
  await melete.open();
  await openFx(page);
  const cv = page.locator('canvas.fxcv');
  await expect(cv).toBeVisible();
  await expect(cv).toHaveClass(/ro/); // «Просто»: кривая только показывается
  await expect(page.locator('[data-fad]')).toHaveCount(3);
  await expect(page.locator('[data-pre]')).toHaveCount(7);
  await expect(page.locator('[data-cut]')).toHaveCount(2);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/eq-simple-phone.png' });

  // ручка «Низ»: тянем вверх — звук и кривая меняются сразу
  const before = await shot(page, cv);
  const f0 = page.locator('[data-fad="0"]'), b0 = await box(f0);
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2 - 30, { steps: 5 });
  const mid = (await fxOf(page)).simple[0].g; // ещё не отпустили — уже изменено
  await page.mouse.up();
  expect(mid).toBeGreaterThan(0);
  expect(await f0.getAttribute('aria-valuenow')).toBe(String(mid));
  expect(await shot(page, cv)).not.toBe(before);
  await expect(page.locator('[data-fadv="0"]')).toContainText('+');

  // двойное касание ручки — в ноль
  await page.mouse.click(b0.x + b0.width / 2, b0.y + 20); await page.mouse.click(b0.x + b0.width / 2, b0.y + 20);
  expect((await fxOf(page)).simple[0].g).toBe(0);

  // готовая настройка «Чище бас»: срез низа включён, ручка «Низ» ниже нуля
  await page.locator('[data-pre="cleanbass"]').click();
  let fx = await fxOf(page);
  expect(fx.cuts.hp).toEqual({ on: true, f: 100 }); expect(fx.simple[0].g).toBe(-2); expect(fx.mode).toBe('simple');
  await expect(page.locator('[data-pre="cleanbass"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-cutv="hp"]')).toContainText('100');

  // срез верха: ползунок влево — включился, 3…20 кГц; двойное касание — выключил
  await page.locator('[data-cut="lp"]').fill('40');
  fx = await fxOf(page);
  expect(fx.cuts.lp.on).toBe(true); expect(fx.cuts.lp.f).toBeLessThan(10000);
  const lp = page.locator('[data-cut="lp"]'), lb = await box(lp);
  await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2); await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
  expect((await fxOf(page)).cuts.lp.on).toBe(false);
  await page.screenshot({ path: 'test-results/eq-simple-phone2.png' });

  // «Без эквалайзера»: держать — нажато, отпустили — нет
  const ab = page.locator('[data-ab]');
  await expect(ab).toBeVisible();
  await ab.dispatchEvent('pointerdown', { pointerId: 3, button: 0 });
  await expect(ab).toHaveAttribute('aria-pressed', 'true');
  await ab.dispatchEvent('pointerup', { pointerId: 3, button: 0 });
  await expect(ab).toHaveAttribute('aria-pressed', 'false');

  // «Профи»: начинается с того, что звучало; точка тянется — частота и усиление
  await page.locator('[data-seg="fxmode"] [data-v="adv"]').click();
  await expect(cv).not.toHaveClass(/ro/);
  expect((await fxOf(page)).mode).toBe('adv');
  await expect(page.locator('.fxb[data-band]')).toHaveCount(6);
  await page.locator('.fxb[data-band="2"]').click(); // колокол 1 кГц
  const info = page.locator('[data-bandinfo]');
  await expect(info).toContainText('1 кГц'); await expect(info).toContainText('широко');
  const cb = await box(cv), x1 = cb.x + 6 + Math.log(1000 / 20) / Math.log(1000) * (cb.width - 12), y0 = cb.y + 10 + 0.5 * (cb.height - 28);
  const beforeP = await shot(page, cv);
  await page.mouse.move(x1, y0); await page.mouse.down();
  await page.mouse.move(x1 - 40, y0 - 30, { steps: 6 });
  const g1 = (await fxOf(page)).adv[2];
  await page.mouse.up();
  expect(g1.g).toBeGreaterThan(0); expect(g1.f).toBeLessThan(1000);
  expect(await shot(page, cv)).not.toBe(beforeP);
  await page.screenshot({ path: 'test-results/eq-pro-phone.png' });
  // подпись у активной точки в данных полосы: «… кГц · +N дБ · …»
  await expect(info).toContainText('дБ');

  // колесо — ширина
  const q0 = (await fxOf(page)).adv[2].q;
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
  await page.mouse.wheel(0, 200);
  expect((await fxOf(page)).adv[2].q).toBeLessThan(q0);

  // кнопки точной подстройки: +1 дБ
  const gB = (await fxOf(page)).adv[2].g;
  await page.locator('[data-step="fg"][data-d="1"]').click();
  expect((await fxOf(page)).adv[2].g).toBe(Math.min(15, gB + 1));
  const fB = (await fxOf(page)).adv[2].f;
  await page.locator('[data-step="ff"][data-d="1"]').click();
  expect((await fxOf(page)).adv[2].f).toBeGreaterThan(fB);

  // двойное касание точки — усиление в ноль
  const p = (await fxOf(page)).adv[2], x2 = cb.x + 6 + Math.log(p.f / 20) / Math.log(1000) * (cb.width - 12), y2 = cb.y + 10 + (0.5 - p.g / 30) * (cb.height - 28);
  await page.mouse.click(x2, y2); await page.mouse.click(x2, y2);
  expect((await fxOf(page)).adv[2].g).toBe(0);

  // назад в «Просто»: настройки полос не теряются
  await page.locator('[data-seg="fxmode"] [data-v="simple"]').click();
  await expect(cv).toHaveClass(/ro/);
  expect((await fxOf(page)).adv.length).toBe(6);
  expect(errors).toEqual([]);
});

test('эквалайзер: свои полосы — сразу «Профи» и подсказка; на компьютере оба вида', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 1536, height: 790 });
  await melete.open();
  await page.evaluate(() => { const mx = window.__melete.audio.mixer; mx.setFx('piano', { mode: 'adv', adv: [{ type: 'peaking', f: 800, g: 3, q: 1, on: true }, { type: 'highshelf', f: 6000, g: -2, q: 0.7, on: true }] }); });
  await openFx(page);
  await expect(page.locator('canvas.fxcv')).not.toHaveClass(/ro/);
  await expect(page.locator('[data-custom]')).toBeVisible();
  await expect(page.locator('.fxb[data-band]')).toHaveCount(2); // полосы не потеряны
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/eq-pro-desktop.png' });
  await page.locator('[data-seg="fxmode"] [data-v="simple"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/eq-simple-desktop.png' });
  expect((await page.evaluate(() => window.__melete.audio.mixer.fx('piano'))).adv[0].f).toBe(800);
  expect(errors).toEqual([]);
});
