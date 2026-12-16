// Обои «Жидкого стекла»: выбор картинки → data-wall и переменная на html; «Убрать» снимает; перезагрузка сохраняет
import { test, expect } from './melete.js';
import zlib from 'zlib';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGNk+M+AClBZTCSBUQ3Dh0EAAFgFAQ0rgJ0nAAAAAElFTkSuQmCC', 'base64');

test('обои: выбор, перезагрузка, удаление', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { glass: true } });
  const de = page.locator('html');
  await expect(de).toHaveAttribute('data-gmode', 'clear');
  await expect(de).not.toHaveAttribute('data-wall', /.*/);
  expect(await page.evaluate(() => indexedDB.databases ? indexedDB.databases().then((l) => l.some((d) => d.name === 'melete.wall')) : false)).toBe(false); // без обоев база не открывалась
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  const pick = page.locator('[data-wallpick]');
  await expect(pick).toBeVisible();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), pick.click()]);
  await fc.setFiles({ name: 'w.png', mimeType: 'image/png', buffer: PNG });
  await expect(de).toHaveAttribute('data-wall', '', { timeout: 8000 });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gl-wall'))).toContain('blob:');
  await expect(de).toHaveAttribute('data-wall-lum', /dark|light/);
  await page.reload(); await page.waitForTimeout(2000);
  await expect(de).toHaveAttribute('data-wall', '');
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  await page.click('[data-wallclear]');
  await expect(de).not.toHaveAttribute('data-wall', /.*/);
  expect(await page.evaluate(() => localStorage.getItem('melete.wall'))).toBeNull();
  expect(errors).toEqual([]);
});

// Эффективная тема следует яркости обоев; удаление возвращает выбранную тему
const png = (c) => { const crc = (b) => { let x = ~0; for (const v of b) { x ^= v; for (let k = 0; k < 8; k++) x = (x >>> 1) ^ (0xEDB88320 & -(x & 1)); } return ~x >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cr]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(8, 0); ih.writeUInt32BE(8, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc(8 * (1 + 24)); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = y * 25 + 1 + x * 3; raw[o] = raw[o + 1] = raw[o + 2] = c; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };

for (const [name, c, kind, sel] of [['тёмные обои при светлой теме', 20, 'dark', 'light'], ['светлые обои при тёмной теме', 235, 'light', 'dark']]) {
  test('обои: ' + name + ' — тема по яркости, удаление возвращает выбранную', async ({ page, melete, errors }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await melete.open({ settings: { glass: true, theme: sel } });
    const de = page.locator('html');
    await expect(de).toHaveAttribute('data-theme', sel);
    await melete.click('.avatar'); await page.waitForTimeout(500);
    await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-wallpick]').click()]);
    await fc.setFiles({ name: 'w.png', mimeType: 'image/png', buffer: png(c) });
    await expect(de).toHaveAttribute('data-wall-lum', kind, { timeout: 8000 });
    await expect(de).toHaveAttribute('data-theme', kind);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1') || '{}').settings?.theme)).toBe(sel); // выбор не тронут
    await page.click('[data-wallclear]');
    await expect(de).not.toHaveAttribute('data-wall', /.*/);
    await expect(de).toHaveAttribute('data-theme', sel);
    expect(errors).toEqual([]);
  });
}

// Автоанализ обоев: рекомендованные затемнение и размытие, строка «Авто», ручная правка, сброс, запечённая картинка
import fs from 'fs';
const pngWH = (w, h, f) => { const crc = (b) => { let x = ~0; for (const v of b) { x ^= v; for (let k = 0; k < 8; k++) x = (x >>> 1) ^ (0xEDB88320 & -(x & 1)); } return ~x >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cr]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (1 + w * 3) + 1 + x * 3, [r, g, b] = f(x, y); raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const LIGHT = pngWH(180, 320, (x, y) => [232 + (y >> 6), 236, 240]);                                   // светлые гладкие
const DARKBUSY = pngWH(180, 320, (x, y) => { const v = (((x / 6) | 0) + ((y / 6) | 0)) % 2 ? 14 : 235; return [v, Math.round(v * 0.9), 20 + (v >> 2)]; });   // тёмные пёстрые с яркими пятнами

test('обои: автоанализ — рекомендации, строка «Авто», ручная правка, сброс, запечённая картинка', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const shots = process.env.WALL_SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
  const shot = async (n) => { if (shots) await page.screenshot({ path: shots + '/' + n + '.png' }); };
  await melete.open({ settings: { glass: true } });
  const de = page.locator('html');
  const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1') || '{}').settings || {});
  const css = (v) => page.evaluate((k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim(), v);
  await melete.click('.avatar'); await page.waitForTimeout(500);
  await page.click('[data-pp="look"]'); await page.waitForTimeout(700);
  const put = async (buf) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-wallpick]').click()]); await fc.setFiles({ name: 'w.png', mimeType: 'image/png', buffer: buf }); };

  await put(LIGHT);
  await expect(de).toHaveAttribute('data-wall-lum', 'light', { timeout: 8000 });
  await expect(page.locator('[data-wallauto-row]')).toBeVisible();
  await expect(page.locator('[data-wallauto-st]')).toContainText(/Авто|Auto/);
  await expect(de).toHaveAttribute('data-wall-baked', '', { timeout: 8000 });                // запечено и поднято
  expect(await css('--gl-wall-dim')).toBe('0'); expect(await css('--gl-wall-blur')).toBe('0px'); expect(await css('--gl-wall')).toContain('blob:');
  const a = await st(); await shot('1-light-smooth-auto');
  expect(a.glassWallTuned).toBe(false); expect(a.glassWallDim).toBeLessThanOrEqual(12); expect(a.glassWallBlur).toBeLessThanOrEqual(3);

  await put(DARKBUSY);
  await expect(de).toHaveAttribute('data-wall-lum', 'dark', { timeout: 8000 });
  await expect(de).toHaveAttribute('data-wall-busy', '');
  await expect(de).toHaveAttribute('data-wall-text', 'boost');
  await expect(de).toHaveAttribute('data-wall-baked', '', { timeout: 8000 });
  await page.waitForTimeout(400);
  const b = await st(); await shot('2-dark-busy-auto');
  expect(b.glassWallDim).toBeGreaterThan(a.glassWallDim + 10); expect(b.glassWallBlur).toBeGreaterThan(a.glassWallBlur + 3); expect(b.glassWallTuned).toBe(false);
  await expect(page.locator('[data-wallauto]')).toHaveCount(0);                              // авто — кнопка сброса не нужна

  // ручная правка: предпросмотр прежним CSS (затемнение не 0), «Авто» для параметра отключено, кнопка сброса появилась
  await page.locator('[data-wallsl="dim"]').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, '5');
  await expect(de).not.toHaveAttribute('data-wall-baked', /.*/);
  expect(await css('--gl-wall-dim')).toBe('0.05');
  const c = await st(); expect(c.glassWallDim).toBe(5); expect(c.glassWallDimUser).toBe(true); expect(c.glassWallBlurUser).toBeFalsy(); expect(c.glassWallTuned).toBe(true);
  await expect(page.locator('[data-wallauto]')).toBeVisible();
  await expect(de).toHaveAttribute('data-wall-baked', '', { timeout: 8000 });                // после паузы — снова запечено
  expect(await css('--gl-wall-dim')).toBe('0');

  // сброс на авто
  await page.click('[data-wallauto]'); await page.waitForTimeout(500);
  const d = await st(); expect(d.glassWallDim).toBe(b.glassWallDim); expect(d.glassWallBlur).toBe(b.glassWallBlur); expect(d.glassWallTuned).toBe(false); expect(d.glassWallDimUser).toBe(false);
  await expect(page.locator('[data-wallauto]')).toHaveCount(0);
  await expect(de).toHaveAttribute('data-wall-baked', '', { timeout: 8000 });

  // перезагрузка: обои, настройки и запечённая картинка сохраняются
  await page.waitForTimeout(600);
  await page.reload(); await page.waitForTimeout(2500);
  await expect(de).toHaveAttribute('data-wall', '');
  await expect(de).toHaveAttribute('data-wall-baked', '', { timeout: 8000 });
  expect(await css('--gl-wall-dim')).toBe('0');
  expect((await st()).glassWallDim).toBe(b.glassWallDim);
  await shot('3-after-reload');
  expect(errors).toEqual([]);
});
