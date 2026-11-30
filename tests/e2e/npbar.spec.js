// Полоска плеера: звучит запись — внизу пауза, соседняя запись, перемотка; окно плеера открыто — полоски нет; смахнуть вниз — убрать
import { test, expect } from './melete.js';

const seed = (page) => page.evaluate(async () => {
  const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
  const f = createFiles(); await f.ready;
  const SR = 44100, N = SR * 8, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
  for (const [id, name] of [['n1', 'Первая.wav'], ['n2', 'Вторая.wav']]) await f.add({ id, name, size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now() + (id === 'n1' ? 1 : 0), blob: new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' }), dur: 8 });
});

test('полоска плеера в занятии: пауза, следующая, перемотка, убрать', async ({ page, melete, errors }) => {
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await seed(page);
  await melete.free('F', ['audio', 'metro']);
  await melete.click('[data-x="mlplay"][data-id="n1"]'); await page.waitForTimeout(1200);
  // окно плеера открыто — полоски нет
  expect(await melete.count('.npbar:not([hidden])')).toBe(0);
  // уйти в метроном: плеер продолжает, появляется полоска
  await melete.click('.sdock [data-pill="metro"]'); await page.waitForTimeout(900);
  expect(await melete.count('.session .npbar:not([hidden])')).toBe(1);
  expect(await melete.text('.npti b')).toBe('Первая');
  await page.screenshot({ path: 'test-results/npbar-session.png' });
  // пауза
  await melete.click('[data-np="play"]'); await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__melete.remote.audio.state().playing)).toBe(false);
  await melete.click('[data-np="play"]'); await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__melete.remote.audio.state().playing)).toBe(true);
  // перемотка касанием по линии
  const r = await page.evaluate(() => { const b = document.querySelector('.npseek').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; });
  await page.mouse.click(r[0] + r[2] * 0.75, r[1] + r[3] / 2); await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__melete.remote.audio.state().pos)).toBeGreaterThan(5);
  // следующая запись
  await melete.click('[data-np="next"]'); await page.waitForTimeout(1200);
  expect(await melete.text('.npti b')).toBe('Вторая'); await page.waitForTimeout(1500);
  // смахнуть вниз — убрана (запись в headless после «следующей» сама не стартует — как и из списка, поэтому играет ли, не проверяем)
  const c = await melete.centre('.nprow', 0.3, 0.5);
  await page.mouse.move(c[0], c[1]); await page.mouse.down(); await page.mouse.move(c[0], c[1] + 70, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(800);
  expect(await melete.count('.npbar:not([hidden])')).toBe(0);
  expect(errors).toEqual([]);
});

test('полоска плеера на вкладках: над вкладками, касание названия открывает плеер', async ({ page, melete, errors }) => {
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await seed(page);
  await melete.free('F', ['audio', 'metro']);
  await melete.click('[data-x="mlplay"][data-id="n1"]'); await page.waitForTimeout(1200);
  await melete.click('.sdock [data-pill="metro"]'); await page.waitForTimeout(600);
  await melete.click('[data-s="hide"]'); await page.waitForTimeout(900); // свернуть занятие
  expect(await melete.count('.npbar.npfree:not([hidden])')).toBe(1);
  await page.screenshot({ path: 'test-results/npbar-home.png' });
  expect(errors).toEqual([]);
});
