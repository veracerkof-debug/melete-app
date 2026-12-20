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
  // одна полоса «Сейчас» (14.12.2026): при свёрнутом занятии запись живёт в полосе занятия над вкладками (.minibar.np),
  // своей полоски плеера там нет (nowplaying.js: merged) (20.12.2026)
  await expect(page.locator('.minibar.np:not([hidden])')).toHaveCount(1);
  await expect(page.locator('.minibar .mbt')).toContainText('Первая');
  await expect(page.locator('.minibar .mbnp:not([hidden])')).toHaveCount(1);
  await expect(page.locator('.npbar.npfree:not([hidden])')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/npbar-home.png' });
  expect(errors).toEqual([]);
});

// Материалы песни: «Добавить» привязывает файл к этой песне; в ноты занятия попадают только её файлы; пауза по касанию времени убрана
test('материалы: файл привязан к песне, чужих нет; касание времени не ставит паузу; короткое занятие — молча', async ({ page, melete, errors }) => {
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await melete.withSong('F', ['notes']);
  await page.evaluate(async () => {
    const f = window.__melete.files; await f.ready;
    await f.add({ id: 'tabA', kind: 'tab', fmt: 'text', name: 'Своя табулатура', ext: 'txt', size: 3, type: 'text/plain', songs: ['zz-train'], created: Date.now(), blob: new Blob(['e|-0-'], { type: 'text/plain' }) });
    await f.add({ id: 'tabB', kind: 'tab', fmt: 'text', name: 'Чужая табулатура', ext: 'txt', size: 3, type: 'text/plain', songs: ['other'], created: Date.now(), blob: new Blob(['e|-1-'], { type: 'text/plain' }) });
  });
  const mats = await page.evaluate(async () => { const m = await import('/src/core/materials.js'); return m.songMaterials(window.__melete, window.__melete.store.songById('zz-train')).map((x) => x.id); });
  expect(mats).toEqual(['tabA']);
  // касание времени паузу не ставит
  await melete.click('#stime'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => !!window.__melete.active.pausedAt)).toBe(false);
  // «Готово» до минуты — без вопросов, занятие закрыто
  await melete.click('[data-s="finish"]'); await page.waitForTimeout(800);
  expect(await melete.count('.session')).toBe(0);
  expect(await melete.count('#sheetLayer .sheet')).toBe(0);
  expect(errors).toEqual([]);
});
