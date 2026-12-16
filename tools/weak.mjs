// Замеры «слабое устройство» (docs/tech/reliability.md, раздел «Слабые устройства: замеры»): окно 390×844, процессор
// замедлен через CDP (Emulation.setCPUThrottlingRate), малая память JS (--js-flags=--max-old-space-size).
//   npm run build   (или MELETE_CHANNEL=dev npx vite build --outDir /tmp/x --emptyOutDir)
//   npx vite preview --outDir /tmp/x --port 4173 --host 127.0.0.1 &
//   PW_CHROMIUM=/opt/pw-browsers/chromium node tools/weak.mjs [url] [--rate=4] [--runs=3] [--only=start,lib300,lib2000,song,player,theory,book]
// Печатает JSON: у каждого сценария — мс до готовности, суммарная блокировка потока (долгие задачи, мс сверх 50) и число долгих задач.
// Воспроизводимость: цифры сравнимы только на одной машине подряд (до и после — чередуя сборки).
import { chromium } from '@playwright/test';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const URL_ = process.argv.find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4173/';
const RATE = +arg('rate', 4), RUNS = +arg('runs', 3), ONLY = arg('only', 'start,lib300,lib2000,song,player,theory,book').split(',');
const TOS = '2026-10-14.1';
const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

const mkSongs = (n, long) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, title: 'Песня номер ' + i, artist: 'Автор ' + (i % 37), created: 1760000000000 + i, createdAt: 1760000000000 + i, difficulty: 1 + (i % 5), mastery: 1, masteryPct: 20, key: ['C', 'G', 'D', 'Am', 'Em'][i % 5], notes: i === 0 && long ? longText() : '' }));
const longText = () => Array.from({ length: 400 }, (_, i) => (i % 4 === 0 ? 'G       C       D       Em\n' : '') + 'Строка текста песни номер ' + (i + 1) + ' и ещё несколько слов для длины\n').join('');

async function newPage(browser, { songs = [], settings = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ru-RU' });
  await ctx.addInitScript(({ songs, settings, tos }) => {
    try {
      if (!localStorage.getItem('practice.v1')) localStorage.setItem('practice.v1', JSON.stringify({ version: 1, sessions: [], updatedAt: 0, songs,
        settings: Object.assign({ goalMin: 300, days: [1, 1, 1, 1, 1, 0, 0], theme: 'system', scale: '5', updatedAt: 0, warmUp: false, toolsTab: { order: [], off: [] }, configured: true, tosOk: tos, lang: 'ru', helpOff: true, calmView: false, uiScale: 1, autoStems: 'off', autoAna: false, profile: { name: 'T', level: 'amateur', instruments: ['guitar'], goal: 'x' } }, settings) }));
    } catch {}
    window.__lt = []; window.__fcp = 0;
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch {}
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === 'first-contentful-paint') window.__fcp = e.startTime; })).observe({ type: 'paint', buffered: true }); } catch {}
  }, { songs, settings, tos: TOS });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160))); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Autoplay|AudioContext/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  return { ctx, page, cdp, errs };
}
const lt = (page) => page.evaluate(() => { const a = window.__lt; const r = { n: a.length, blockMs: Math.round(a.reduce((s, d) => s + Math.max(0, d - 50), 0)), max: Math.round(Math.max(0, ...a)) }; window.__lt.length = 0; return r; });
const clear = (page) => page.evaluate(() => { window.__lt.length = 0; });
let STEP = '';
const timed = async (page, fn, wait, timeout = 60000, name = '') => {
  STEP = name || STEP; // fn — действие, wait — условие в странице; → мс от действия до условия (кадр после условия)
  await clear(page);
  const t0 = Date.now(); await fn(); await page.waitForFunction(wait.f, wait.a, { timeout, polling: 'raf' }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { ms: Date.now() - t0, ...(await lt(page)) };
};
const ready = (page) => page.waitForSelector('.tabbar .tab', { timeout: 90000 });

async function start(browser) {
  const { ctx, page, errs } = await newPage(browser, { songs: mkSongs(40) });
  await page.goto(URL_, { waitUntil: 'load' }); await ready(page); await page.waitForTimeout(1500);
  const t0 = Date.now(); await page.reload({ waitUntil: 'load' }); await ready(page); const tReady = Date.now() - t0;
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => { const res = performance.getEntriesByType('resource').filter((x) => /\.js(\?|$)/.test(x.name)); return { fcp: Math.round(window.__fcp), jsKB: Math.round(res.reduce((a, x) => a + (x.encodedBodySize || 0), 0) / 1024), jsN: res.length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0 }; });
  const l = await lt(page); await ctx.close();
  return { tabsReadyMs: tReady, ...r, startLongN: l.n, startBlockMs: l.blockMs, startLongMax: l.max, errs: errs.length };
}

async function library(browser, n) {
  const { ctx, page, errs } = await newPage(browser, { songs: mkSongs(n) });
  await page.goto(URL_, { waitUntil: 'load' }); await ready(page); await page.waitForTimeout(1500);
  const out = {};
  out.open = await timed(page, () => page.evaluate(() => document.querySelector('.tabbar [data-tab="library"]')?.click()), { f: () => document.querySelectorAll('.stile3').length > 5 });
  await page.waitForTimeout(800);
  out.rowsInDom = await page.evaluate(() => document.querySelectorAll('.stile3').length);
  // поиск: три знака подряд, как с клавиатуры (интервал 80 мс); ответ — список сократился до нужного
  const want = n > 100 ? 11 : 11; // «номер 17»: у 300 песен 11 строк (17, 170–179), у 2000 — 111
  await page.evaluate(() => document.querySelector('[data-input="q"]').focus()); await clear(page);
  const t0 = Date.now();
  await page.keyboard.type('номер 17', { delay: 80 });
  await page.waitForFunction((w) => document.querySelectorAll('.stile3').length === w, n > 1000 ? 111 : 11, { timeout: 60000, polling: 'raf' });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const typed = 'номер 17'.length * 80;
  out.search = { totalMs: Date.now() - t0, afterTypingMs: Date.now() - t0 - typed, ...(await lt(page)), rows: await page.evaluate(() => document.querySelectorAll('.stile3').length) };
  await ctx.close(); out.errs = errs.length; void want; return out;
}

async function song(browser) {
  const { ctx, page, errs } = await newPage(browser, { songs: mkSongs(300, true) });
  await page.goto(URL_, { waitUntil: 'load' }); await ready(page); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('.tabbar [data-tab="library"]')?.click()); await page.waitForSelector('.stile3'); await page.waitForTimeout(800);
  const open = await timed(page, () => page.locator('[data-song="p0"]').click(), { f: () => !!document.querySelector('.session .pane') });
  await ctx.close(); return { open, errs: errs.length };
}

// Запись в базу файлов напрямую (practice-audio / tracks): WAV моно 22,05 кГц, sec секунд, аккорд Am
const seedAudio = (page, sec) => page.evaluate(async (sec) => {
  const SR = 22050, N = SR * sec, x = new Int16Array(N);
  for (let i = 0; i < N; i++) { const t = i / SR; x[i] = 9000 * (Math.sin(2 * Math.PI * 220 * t) + 0.7 * Math.sin(2 * Math.PI * 261.63 * t) + 0.6 * Math.sin(2 * Math.PI * 329.63 * t)) / 2.3; }
  const h = new DataView(new ArrayBuffer(44)), w = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + N * 2, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, SR, true); h.setUint32(28, SR * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, N * 2, true);
  const blob = new Blob([h, x], { type: 'audio/wav' });
  await new Promise((res, rej) => { const r = indexedDB.open('practice-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id' }); r.onsuccess = () => { const t = r.result.transaction('tracks', 'readwrite'); t.objectStore('tracks').put({ id: 'r1', name: 'тест.wav', size: blob.size, type: 'audio/wav', kind: 'audio', songs: [], created: Date.now(), blob, dur: sec }); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }; r.onerror = () => rej(r.error); });
}, sec);

async function player(browser) {
  const { ctx, page, errs } = await newPage(browser, { songs: mkSongs(40) });
  await page.goto(URL_, { waitUntil: 'load' }); await ready(page); await seedAudio(page, 90); await page.reload({ waitUntil: 'load' }); await ready(page); await page.waitForTimeout(1500);
  const out = {};
  await page.evaluate(() => document.querySelector('.tabbar [data-tab="tools"]')?.click()); await page.waitForSelector('[data-open-tool="audio"]');
  STEP = 'openLibrary'; out.openLibrary = await timed(page, () => page.evaluate(() => document.querySelector('[data-open-tool="audio"]')?.click()), { f: () => !!document.querySelector('[data-x="mlplay"][data-id="r1"]') });
  STEP = 'play'; out.play = await timed(page, async () => { await page.locator('[data-x="mlplay"][data-id="r1"]').click(); }, { f: () => !!document.querySelector('[data-x="mlopen"]') });
  await page.waitForTimeout(1500);
  STEP = 'openPlayer'; out.openPlayer = await timed(page, () => page.evaluate(() => document.querySelector('[data-x="mlopen"]')?.click()), { f: () => !!document.querySelector('#ratev') });
  STEP = 'slower'; out.slower = await timed(page, () => page.evaluate(() => document.querySelector('[data-step="arate"][data-d="-1"]')?.click()), { f: () => /0[,.]9|9\d/.test(document.querySelector('#ratev')?.textContent || '') });
  out.rate = await page.evaluate(() => document.querySelector('#ratev')?.textContent);
  STEP = 'loop'; out.loop = await timed(page, async () => { await page.evaluate(() => document.querySelector('[data-x="aab"]')?.click()); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('[data-x="aab"]')?.click()); }, { f: () => document.querySelector('[data-x="aab"]')?.getAttribute('aria-pressed') === 'true' });
  // главный поток при воспроизведении: сколько долгих задач за 4 с звучания со скоростью 0,9 и петлёй
  await clear(page); await page.waitForTimeout(4000); out.playing4s = await lt(page);
  out.pitchKeep = await page.evaluate(() => { const v = document.querySelector('video, audio'); return v ? { pp: v.preservesPitch ?? v.webkitPreservesPitch, rate: v.playbackRate } : 'нет элемента (движок Web Audio)'; });
  await ctx.close(); out.errs = errs.length; return out;
}

// Вкладка «Теория» / «Учебник»: открытие плиткой и первая отрисовка
async function tool(browser, id, sel) {
  const { ctx, page, errs } = await newPage(browser, { songs: mkSongs(40) });
  await page.goto(URL_, { waitUntil: 'load' }); await ready(page); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('.tabbar [data-tab="tools"]')?.click()); await page.waitForSelector('[data-open-tool="theory"]');
  const open = await timed(page, () => page.evaluate(() => document.querySelector('[data-open-tool="theory"]')?.click()), { f: () => !!document.querySelector('.session .pane, .toolview, [data-tool="theory"]') });
  let sub = null;
  if (id === 'book') sub = await timed(page, () => page.evaluate(() => document.querySelector('[data-tv-grp="book"]')?.click()), { f: () => !!document.querySelector('[data-tool="book"], .bkch, .book') });
  await ctx.close(); void sel; return { open, sub, errs: errs.length };
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox', '--js-flags=--max-old-space-size=256', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const all = { rate: RATE, runs: RUNS, url: URL_ };
const rep = async (name, fn) => {
  if (!ONLY.includes(name)) return;
  const rs = []; for (let i = 0; i < RUNS; i++) { try { rs.push(await fn()); } catch (e) { rs.push({ fail: String(e.message).slice(0, 120) + ' @' + STEP }); } }
  // медиана по числовым полям, рекурсивно
  const merge = (xs) => { const ok = xs.filter((x) => x && !x.fail); if (!ok.length) return xs[0]; const o = {}; Object.keys(ok[0]).forEach((k) => { const v = ok.map((x) => x[k]); o[k] = typeof v[0] === 'number' ? med(v) : v[0] && typeof v[0] === 'object' ? merge(v) : v[0]; }); if (xs.some((x) => x.fail)) o.fails = xs.filter((x) => x.fail).map((x) => x.fail); return o; };
  all[name] = merge(rs);
};
await rep('start', () => start(browser));
await rep('lib300', () => library(browser, 300));
await rep('lib2000', () => library(browser, 2000));
await rep('song', () => song(browser));
await rep('player', () => player(browser));
await rep('theory', () => tool(browser, 'theory'));
await rep('book', () => tool(browser, 'book'));
console.log(JSON.stringify(all, null, 1));
await browser.close();
