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
