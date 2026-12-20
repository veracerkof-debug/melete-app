// Варианты (dev): раздел в профиле, переключатель ревербов; ревербы Airwindows работают в звуковом движке браузера
import { test, expect } from './melete.js';

test('варианты и ревербы Airwindows', async ({ page, melete, errors }) => {
  await melete.open();
  // сам звук: OfflineAudioContext с worklet — удар → хвост, без NaN
  const r = await page.evaluate(async () => {
    const out = {};
    for (const algo of ['galactic', 'verbity']) {
      const c = new OfflineAudioContext(2, 48000 * 3, 48000);
      await c.audioWorklet.addModule('/src/audio/wl/airwin.worklet.js');
      const b = c.createBuffer(1, 128, 48000); b.getChannelData(0)[0] = 1;
      const s = c.createBufferSource(); s.buffer = b;
      const n = new AudioWorkletNode(c, 'melete-airwin', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { algo, a: 0.5, b: 0.5, c: 0.5, d: 0.6, lvl: 1 } });
      s.connect(n).connect(c.destination); s.start();
      const buf = await c.startRendering(), d = buf.getChannelData(0);
      let e1 = 0, ok = true; for (let i = 0; i < 48000; i++) { e1 += d[i] * d[i]; if (!Number.isFinite(d[i])) ok = false; }
      out[algo] = { ok, loud: e1 > 1e-8 };
    }
    return out;
  });
  expect(r).toEqual({ galactic: { ok: true, loud: true }, verbity: { ok: true, loud: true } });
  // раздел «Варианты» (сборка у себя — канал dev) — только когда есть что выбирать; с 19.12.2026 есть вариант захвата
  // микрофона лупера (looperCap) — раздел на виду (20.12.2026; с 05.11 до 19.12 вариантов не было, раздела тоже)
  const nVar = await page.evaluate(async () => (await import('/src/core/variants.js')).VARIANTS.length);
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await expect(page.locator('[data-act="variants"]')).toHaveCount(nVar ? 1 : 0);
  await expect(page.locator('html.tablabels')).toHaveCount(1);
  // звук пространств — обычная настройка звука (не вариант)
  const al = await page.evaluate(async () => (await import('/src/audio/perf.js')).verbAlgo());
  expect(al).toBe('melete');
  await page.screenshot({ path: 'test-results/variants.png' });
  void errors;
});
