// Вид «Дорожки» мультитрека (mtmix.js): строки по классам, наборы, M и S, панорама, свой набор
import { test, expect } from './melete.js';

test('мультитрек: наборы по классам, M, S, панорама', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 8000, N = SR * 2, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
    const blob = () => new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' });
    const pk = Array.from({ length: 60 }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i / 5)));
    await f.add({ id: 'mt1', name: 'Song.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: blob(), dur: 2, mt: { n: 4 } });
    const T = [['mt-drums', 'Drums', 'drums'], ['mt-eg1', 'EG 1', 'guitar'], ['mt-vox', 'Lead', 'vocals'], ['mt-click', 'Click Track', 'click']];
    for (let i = 0; i < T.length; i++) await f.add({ id: 'mts' + i, name: T[i][1] + '.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() + i + 1, blob: blob(), dur: 2, peaks: pk, stem: { src: 'mt1', part: T[i][0], mode: 'mt', mt: true, label: T[i][1], cls: T[i][2], order: i } });
  });
  await melete.free('F', ['audio']);
  await melete.click('[data-x="mlplay"][data-id="mt1"]'); await page.waitForTimeout(1000);
  await melete.click('[data-x="mlopen"]'); await page.waitForTimeout(600);
  await melete.click('[data-x="apv"][data-v="stems"]'); await page.waitForTimeout(600);
  await expect(page.locator('.mtrow')).toHaveCount(4);
  await expect(page.locator('.mtrow[data-cls="guitar"] .mtnt')).toHaveText('EG 1');
  expect(await page.locator('.mtrow .mtlv svg path').count()).toBe(4);
  // «Без гитар»: гитара выключена, остальное слышно
  await page.locator('[data-mtp="noGtr"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow[data-mt="mt-eg1"]')).toHaveClass(/mu/);
  await expect(page.locator('.mtrow[data-mt="mt-drums"]')).not.toHaveClass(/mu/);
  // «Ритм»: ударные и клик слышно, вокал и гитара — нет
  await page.locator('[data-mtp="rhythm"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow[data-mt="mt-vox"]')).toHaveClass(/mu/);
  await expect(page.locator('.mtrow[data-mt="mt-click"]')).not.toHaveClass(/mu/);
  await page.locator('[data-mtp="all"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.mtrow.mu')).toHaveCount(0);
  // M — выкл и обратно
  await page.locator('[data-mtm="mt-drums"]').click();
  await expect(page.locator('.mtrow[data-mt="mt-drums"]')).toHaveClass(/mu/);
  await expect(page.locator('[data-mtm="mt-drums"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-mtm="mt-drums"]').click();
  await expect(page.locator('.mtrow.mu')).toHaveCount(0);
  // S — остальные молчат (sil), снятие возвращает
  await page.locator('[data-mts="mt-vox"]').click();
  await expect(page.locator('.mtrow[data-mt="mt-vox"]')).toHaveClass(/sl/);
  await expect(page.locator('.mtrow.sil')).toHaveCount(3);
  await page.locator('[data-mts="mt-vox"]').click();
  await expect(page.locator('.mtrow.sil')).toHaveCount(0);
  // панорама хранится
  await page.locator('[data-mtpan="mt-vox"]').fill('-50'); await page.waitForTimeout(200);
  const pan = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('practice.v1.tools') || '{}'); return s.audio && s.audio.ppan; });
  expect(JSON.stringify(pan)).toContain('-0.5');
  // размер «половина» (если окно есть) — без панорамы не проверяем здесь: компактный вид в юнит-тестах CSS
  expect(errors).toEqual([]);
});
