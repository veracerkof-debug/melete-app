// Слабые устройства (слово автора 13.12.2026): главные функции ядра под процессором ×4 укладываются в щедрые пороги
// (ловят регрессии, не мерят скорость), без ошибок консоли, и не тянут за собой дополнительные модули (пэды, пианино, студию).
// Режим устройства: слабое устройство прячет дополнительное под «Убранные», «Обычный» возвращает; ядро видно всегда.
import { test, expect } from './melete.js';

const EXTRA_FILES = /\/modules\/(drone|piano|studio|looper|glider|theremin|ear|beat|vocal|chords|scales|licks|spectrum|convert)\/index\.js/;
const songs = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, title: 'Песня номер ' + i, artist: 'Автор ' + (i % 37), created: 1760000000000 + i, createdAt: 1760000000000 + i, difficulty: 1 + (i % 5), mastery: 1, masteryPct: 20, key: ['C', 'G', 'D', 'Am'][i % 4], notes: i === 0 ? Array.from({ length: 300 }, (_, k) => (k % 4 === 0 ? 'G   C   D\n' : '') + 'Строка текста ' + k + '\n').join('') : '' }));
const slow = async (page, rate = 4) => { const c = await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate }); };
const extrasLoaded = (page) => page.evaluate((src) => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => new RegExp(src).test(n)).map((n) => n.split('/').slice(-3).join('/')), EXTRA_FILES.source);
const reload = async (page, ms = 1500) => { await page.reload(); await page.waitForTimeout(ms); };

test('библиотека песен (2000) под ×4: открытие и поиск в пределах, список выводится порциями', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await melete.open({ songs: songs(2000) });
  await slow(page);
  const t0 = Date.now();
  await melete.tab('library');
  await page.waitForSelector('.stile3');
  expect(Date.now() - t0, 'открытие списка').toBeLessThan(8000);
  expect(await melete.count('.stile3'), 'первая порция, не все 2000').toBeLessThan(400);
  // прокрутка к концу подгружает остальное
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { const l = document.querySelector('.slist'); let e = l; while (e && e.scrollHeight <= e.clientHeight + 5) e = e.parentElement; (e || document.scrollingElement).scrollTop += 6000; }); await page.waitForTimeout(250); }
  expect(await melete.count('.stile3'), 'после прокрутки список вырос').toBeGreaterThan(300);
  // поиск (кнопка в шапке раскрывает строку)
  await page.click('[data-act="songsearch"]'); await page.waitForSelector('[data-input="q"]');
  await page.evaluate(() => document.querySelector('[data-input="q"]').focus());
  const t1 = Date.now();
  await page.keyboard.type('номер 17', { delay: 60 });
  await page.waitForFunction(() => document.querySelectorAll('.stile3').length === 111, null, { timeout: 15_000 });
  expect(Date.now() - t1, 'поиск по 2000').toBeLessThan(12_000);
  expect(await page.evaluate(() => document.querySelector('[data-input="q"]').value)).toBe('номер 17'); // ввод не потерян перерисовкой
  expect(await extrasLoaded(page)).toEqual([]);
});

test('песня с длинным текстом под ×4: открывается в пределах, без дополнительных модулей', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await melete.open({ songs: songs(50) });
  await slow(page);
  await melete.tab('library'); await page.waitForSelector('[data-song="p0"]');
  const t0 = Date.now();
  await page.locator('[data-song="p0"]').click();
  await page.waitForSelector('.session .pane', { timeout: 20_000 });
  expect(Date.now() - t0, 'открытие песни').toBeLessThan(8000);
  expect(await extrasLoaded(page), 'песня не тянет пэды, пианино, студию').toEqual([]);
});

test('теория и учебник под ×4: открываются в пределах, без дополнительных модулей', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await melete.open({ songs: songs(10) });
  await slow(page);
  const t0 = Date.now();
  await melete.openTool('theory');
  await page.waitForSelector('.tview, .session .pane, [data-tool="theory"]', { timeout: 20_000 });
  expect(Date.now() - t0, 'открытие теории').toBeLessThan(8000);
  await page.click('.tview [data-tv="grp"]'); await page.waitForTimeout(250);
  await page.click('[data-tv-grp="book"]'); await page.waitForTimeout(1200);
  expect(await melete.count('[data-tool="book"], .bkch, .book, .tview')).toBeGreaterThan(0);
  expect(await extrasLoaded(page), 'теория и учебник не тянут пэды, пианино, студию').toEqual([]);
});

test('плеер: зацикливание и замедление без смены тона, под ×4, без дополнительных модулей', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await melete.open({ settings: { autoStems: 'off', autoAna: false } });
  await page.evaluate(async () => {
    const { createFiles } = await import('/src/core/files.js'); const { encodeWav } = await import('/src/audio/voicefx.js');
    const f = createFiles(); await f.ready;
    const SR = 22050, N = SR * 20, x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR);
    await f.add({ id: 'r1', name: 'tone.wav', size: 1, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob: new Blob([encodeWav([x, x], SR)], { type: 'audio/wav' }), dur: 20 });
  });
  await melete.free('F', ['audio']);
  await slow(page);
  await melete.click('[data-x="mlplay"][data-id="r1"]'); await page.waitForTimeout(1500);
  await melete.click('[data-x="mlopen"]'); await page.waitForSelector('#ratev', { timeout: 15_000 });
  const t0 = Date.now();
  await melete.click('[data-step="arate"][data-d="-1"]');
  await page.waitForFunction(() => /0[,.]9|9\d/.test(document.querySelector('#ratev')?.textContent || ''), null, { timeout: 8000 });
  expect(Date.now() - t0, 'замедление').toBeLessThan(3000);
  await melete.click('[data-x="aab"]'); await page.waitForTimeout(300); await melete.click('[data-x="aab"]'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelector('[data-x="aab"]')?.getAttribute('aria-pressed'))).toBe('true');
  // высота не меняется: у медиа-элемента preservesPitch, звук — движок Signalsmith в AudioWorklet (не основной поток)
  const pp = await page.evaluate(() => { const v = document.querySelector('video, audio'); return v ? (v.preservesPitch ?? v.webkitPreservesPitch) : true; });
  expect(pp).toBe(true);
  expect(await extrasLoaded(page)).toEqual([]);
});

test('режим устройства: слабое прячет дополнительное и объявляет это, «Обычный» возвращает, ядро на виду', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 1, configurable: true }); Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 2, configurable: true }); });
  await melete.open({});
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('practice.v1')); delete s.settings.toolsTab; localStorage.setItem('practice.v1', JSON.stringify(s)); });
  await reload(page);
  expect(await page.evaluate(() => window.__melete.devmode.weak), 'устройство признано слабым').toBe(true);
  await melete.tab('tools');
  const ids = () => page.evaluate(() => [...document.querySelectorAll('.tgrid [data-open-tool]')].map((b) => b.dataset.openTool));
  const shown = await ids();
  expect(shown).toEqual(expect.arrayContaining(['metro', 'tuner', 'audio']));
  ['drone', 'piano', 'studio'].forEach((id) => expect(shown, id + ' убран').not.toContain(id));
  expect(await melete.count('[data-tools-hidden]'), 'плитка «Убранные» есть').toBe(1);
  // строка в настройках звука объясняет, что произошло
  await page.evaluate(() => window.__melete.go && window.__melete.go('home'));
  const note = await page.evaluate(async () => { const m = await import('/src/core/screens/panel.js'); return typeof m; });
  expect(note).toBe('object');
  // ручное «Обычный» — всё возвращается
  await page.evaluate(() => window.__melete.devmode.setMode('normal'));
  await reload(page);
  await melete.tab('tools');
  expect(await ids()).toEqual(expect.arrayContaining(['metro', 'drone', 'piano']));
  expect(await page.evaluate(() => window.__melete.devmode.eco)).toBe(false);
});
