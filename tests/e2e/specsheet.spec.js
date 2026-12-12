// Анализ звука в медиатеке (12.12.2026): меню записи → шторка с полосами; сравнение с образцом; отчёт копируется
import { test, expect } from './melete.js';
import fs from 'fs'; import os from 'os'; import path from 'path';
function wav(freq, name) {
  const sr = 22050, n = sr * 3, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freq * i / sr) * 12000), 44 + i * 2);
  const p = path.join(os.tmpdir(), name); fs.writeFileSync(p, b); return p;
}
test('анализ звука: полосы, сравнение, отчёт', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { upOk: 2 } });
  await melete.free('F', ['audio']); await page.waitForTimeout(1200);
  const fc = page.waitForEvent('filechooser'); await page.locator('.session [data-x="aadd"]').first().click(); await (await fc).setFiles([wav(100, 'bas.wav'), wav(3000, 'hig.wav')]);
  await page.waitForTimeout(1800);
  await page.getByText('Готово', { exact: true }).first().click(); await page.waitForTimeout(500); // после добавления двух файлов включён выбор
  await page.waitForSelector('[data-x="mlmenu"]', { state: 'attached', timeout: 5000 }).catch(() => {});
  await page.locator('[data-x="mlmenu"]').first().dispatchEvent('click');
  await page.waitForTimeout(500);
  await page.locator('[data-m="spec"]').click();
  await expect(page.locator('.sheet .spbars .spb')).toHaveCount(7, { timeout: 15000 });
  await page.locator('[data-sp="ref"]').click();
  await page.locator('[data-sp-ref]').first().click();
  await expect(page.locator('.sheet .spt u')).toHaveCount(7, { timeout: 15000 });
  await page.screenshot({ path: 'test-results/spec-sheet.png' });
  expect(errors).toEqual([]);
});
