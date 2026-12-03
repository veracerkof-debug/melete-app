// Строка мультитрека в медиатеке: свой вид (.mlrow.mt, полоски по классам), чип «Мультитреки», фильтр
import { test, expect } from './melete.js';

test('мультитрек в списке: другой вид, чип и фильтр', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 8000, N = SR * 2, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
    const blob = () => new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' });
    const pk = Array.from({ length: 60 }, (_, i) => 0.2 + 0.5 * Math.abs(Math.sin(i / 5)));
    await f.add({ id: 'plain1', name: 'Обычная запись.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() - 5, blob: blob(), dur: 2, peaks: pk });
    await f.add({ id: 'mt1', name: 'Song.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: blob(), dur: 2, peaks: pk, mt: { n: 4 } });
    const T = [['mt-drums', 'Drums', 'drums'], ['mt-eg1', 'EG 1', 'guitar'], ['mt-vox', 'Lead', 'vocals'], ['mt-click', 'Click Track', 'click']];
    for (let i = 0; i < T.length; i++) await f.add({ id: 'mts' + i, name: T[i][1] + '.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() + i + 1, blob: blob(), dur: 2, peaks: pk, stem: { src: 'mt1', part: T[i][0], mode: 'mt', mt: true, label: T[i][1], cls: T[i][2], order: i } });
  });
  await melete.free('F', ['audio']);
  const row = page.locator('.mlrow.mt');
  await expect(row).toHaveCount(1);
  await expect(row.locator('.mlart.mt .mtst i')).toHaveCount(4);
  await expect(row.locator('.mlart.mt i[data-c="guitar"]')).toHaveCount(1);
  await expect(row.locator('.mltxt small')).toContainText('4');
  await expect(page.locator('.mlrow:not(.mt)')).toHaveCount(1);
  const chip = page.locator('.mlcat.mtc'); await expect(chip).toHaveCount(1);
  if (process.env.MT_SHOT) { await page.screenshot({ path: process.env.MT_SHOT + '/list.png' }); }
  await chip.click();
  await expect(page.locator('.mlrow')).toHaveCount(1);
  await expect(page.locator('.mlrow.mt')).toHaveCount(1);
  await melete.click('[data-x="mlplay"][data-id="mt1"]'); await page.waitForTimeout(800);
  await expect(page.locator('.mlmini .mlart.mt')).toHaveCount(1);
  if (process.env.MT_SHOT) { await page.screenshot({ path: process.env.MT_SHOT + '/mini.png' }); }
  expect(errors).toEqual([]);
});
