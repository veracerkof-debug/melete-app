// Замер производительности (docs/tech/performance.md): телефон 390×844, CPU ×4 (CDP), сборка из `vite preview`.
//   npm run build && npx vite preview --port 4173 --host 127.0.0.1 &
//   PW_CHROMIUM=/opt/pw-browsers/chromium node tools/perf.mjs [url] [runs] [--glass]
// Печатает JSON: старт (FCP, LCP, долгие задачи, скрипты), список песен (кадры при прокрутке), вкладка «Инструменты», открытие инструмента.
import { chromium } from '@playwright/test';

const URL_ = process.argv.find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4173/';
const RUNS = +(process.argv.find((a) => /^\d+$/.test(a)) || 3);
const GLASS = process.argv.includes('--glass');
const TOS = '2026-10-14.1';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };

const seed = (glass) => {
  const songs = [];
  for (let i = 0; i < 400; i++) songs.push({ id: 'p' + i, title: 'Песня номер ' + i, artist: 'Автор ' + (i % 37), created: 1760000000000 + i, createdAt: 1760000000000 + i, difficulty: 1 + (i % 5), notes: 'Куплет\nтекст ' + i });
  return { glass: !!glass, songs };
};

async function newPage(browser, glass) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ru-RU' });
  // готовый профиль (version/sessions обязательны — иначе «данные не читаются»), без онбординга и соглашения
  await ctx.addInitScript(({ s, tos }) => {
    try {
      if (!localStorage.getItem('practice.v1')) localStorage.setItem('practice.v1', JSON.stringify({ version: 1, sessions: [], updatedAt: 0, songs: s.songs,
        settings: { goalMin: 300, days: [1, 1, 1, 1, 1, 0, 0], theme: 'system', scale: '5', updatedAt: 0, warmUp: false, toolsTab: { order: [], off: [] }, configured: true, tosOk: tos, lang: 'ru', helpOff: true, calmView: false, uiScale: 1, glass: s.glass, profile: { name: 'A', instruments: ['guitar'], level: 'amateur', priorHours: 0, createdAt: 1760000000000 } } }));
    } catch {}
    // счётчики таймеров: сколько работы в простое
    window.__tm = { to: 0, iv: 0, raf: 0 };
    { const st = window.setTimeout, si = window.setInterval, rf = window.requestAnimationFrame;
      window.setTimeout = function (...a) { window.__tm.to++; return st.apply(this, a); };
      window.setInterval = function (...a) { window.__tm.iv++; return si.apply(this, a); };
      window.requestAnimationFrame = function (...a) { window.__tm.raf++; return rf.apply(this, a); }; }
    window.__lt = []; window.__lcp = 0; window.__fcp = 0;
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); } catch {}
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.__lcp = e.startTime; })).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === 'first-contentful-paint') window.__fcp = e.startTime; })).observe({ type: 'paint', buffered: true }); } catch {}
  }, { s: seed(glass), tos: TOS });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Performance.enable');
  return { ctx, page, cdp };
}
const metrics = async (cdp) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

async function startup(browser) {
  const { ctx, page, cdp } = await newPage(browser, GLASS);
  const got = [];
  const urls = new Map();
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url.split('/').slice(-1)[0].split('?')[0]));
  cdp.on('Network.loadingFinished', (e) => { if (urls.has(e.requestId)) got.push([urls.get(e.requestId), e.encodedDataLength, Date.now()]); });
  await page.goto(URL_, { waitUntil: 'load' }); await page.waitForSelector('.tabbar .tab', { timeout: 60000 }); await page.waitForTimeout(1500);
  const t0 = Date.now();
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.tabbar .tab', { timeout: 60000 });
  const tReadyAbs = Date.now(), tReady = tReadyAbs - t0;
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const res = performance.getEntriesByType('resource');
    const js = res.filter((x) => /\.js(\?|$)/.test(x.name));
    const nav = performance.getEntriesByType('navigation')[0];
    return { fcp: Math.round(window.__fcp), lcp: Math.round(window.__lcp), dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd),
      lt: window.__lt, jsCount: js.length, jsKB: Math.round(js.reduce((a, x) => a + (x.decodedBodySize || x.encodedBodySize || x.transferSize || 0), 0) / 1024), allCount: res.length, allKB: Math.round(res.reduce((a, x) => a + (x.decodedBodySize || x.encodedBodySize || x.transferSize || 0), 0) / 1024),
      big: js.sort((a, b) => b.decodedBodySize - a.decodedBodySize).slice(0, 8).map((x) => x.name.split('/').pop() + ':' + Math.round(x.decodedBodySize / 1024)),
      heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0 };
  });
  const m = await metrics(cdp);
  await ctx.close();
  const jsg = got.filter((g) => /\.js$/.test(g[0])), tot = (a) => Math.round(a.reduce((x, g) => x + g[1], 0) / 1024);
  r.readyKB = tot(got.filter((g) => g[2] <= tReadyAbs)); r.readyJsKB = tot(jsg.filter((g) => g[2] <= tReadyAbs));
  r.jsCount = jsg.length; r.jsKB = tot(jsg); r.allCount = got.length; r.allKB = tot(got);
  r.big = got.sort((a, b) => b[1] - a[1]).slice(0, 8).map((g) => g[0] + ':' + Math.round(g[1] / 1024));
  return { ...r, tReady, ltN: r.lt.length, ltSum: r.lt.reduce((a, x) => a + x[1], 0), ltMax: Math.max(0, ...r.lt.map((x) => x[1])), script: Math.round(m.ScriptDuration * 1000), layout: Math.round(m.LayoutDuration * 1000), style: Math.round(m.RecalcStyleDuration * 1000), nodes: m.Nodes };
}

async function frames(page, ms) {
  return page.evaluate((ms) => new Promise((res) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(d); }; requestAnimationFrame(f); }), ms);
}

async function interactions(browser) {
  const { ctx, page, cdp } = await newPage(browser, GLASS);
  await page.goto(URL_, { waitUntil: 'load' });
  await page.waitForSelector('.tabbar .tab', { timeout: 60000 });
  await page.waitForTimeout(1500);
  const out = {};
  // простой на главной: 5 с, сколько таймеров и кадров запрошено
  const m0i = await metrics(cdp);
  await page.evaluate(() => { window.__tm.to = window.__tm.raf = 0; window.__lt.length = 0; });
  await page.waitForTimeout(5000);
  out.idle = await page.evaluate(() => ({ ...window.__tm, lt: window.__lt.length }));
  const m1i = await metrics(cdp); out.idle.scriptMs = Math.round((m1i.ScriptDuration - m0i.ScriptDuration) * 1000); out.idle.taskMs = Math.round((m1i.TaskDuration - m0i.TaskDuration) * 1000);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((b) => b.dataset.tab));
  out.tabs = tabs.join(',');
  // длинный список песен
  const tL = Date.now();
  await page.evaluate(() => { window.__lt.length = 0; document.querySelector('.tabbar [data-tab="library"]')?.click(); });
  await page.waitForFunction(() => document.querySelectorAll('.stile3').length >= 400, null, { timeout: 30000 });
  out.libOpen = { ms: Date.now() - tL };
  await page.waitForTimeout(1200);
  out.libOpen.lt = await page.evaluate(() => window.__lt.reduce((a, x) => a + x[1], 0));
  out.songRows = await page.evaluate(() => document.querySelectorAll('.stile3').length);
  out.nodes = (await metrics(cdp)).Nodes;
  out.dbg = await page.evaluate(() => ({ h: document.body.innerText.slice(0, 400), rows: document.querySelectorAll('.stile3').length }));
  const sc = await page.evaluate(() => { let e = document.querySelector('.stile3'); while (e && e.scrollHeight <= e.clientHeight + 5) e = e.parentElement; return e ? (e.id ? '#' + e.id : e.className) : null; });
  out.scroller = sc;
  const m0 = await metrics(cdp);
  const fp = frames(page, 2500);
  await page.evaluate(async () => { let e = document.querySelector('.stile3'); while (e && e.scrollHeight <= e.clientHeight + 5) e = e.parentElement; e = e || document.scrollingElement; let y = 0; for (let i = 0; i < 40; i++) { y += 300; e.scrollTop = y; await new Promise((r) => setTimeout(r, 50)); } });
  const fr = await fp; const m1 = await metrics(cdp);
  out.scroll = { p50: +med(fr).toFixed(1), p95: +pct(fr, 0.95).toFixed(1), max: +Math.max(...fr).toFixed(1), n: fr.length, layoutMs: Math.round((m1.LayoutDuration - m0.LayoutDuration) * 1000), styleMs: Math.round((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000), scriptMs: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000) };
  // вкладка «Инструменты» и открытие метронома
  const tClick = async (sel, wait) => { const t = Date.now(); await page.evaluate((s) => { window.__lt.length = 0; document.querySelector(s)?.click(); }, sel); await page.waitForSelector(wait, { timeout: 20000 }); const ms = Date.now() - t; await page.waitForTimeout(600); const lt = await page.evaluate(() => window.__lt.reduce((a, x) => a + x[1], 0)); return { ms, lt }; };
  out.toolsTab = await tClick('.tabbar [data-tab="tools"]', '[data-open-tool]');
  out.openMetro = await tClick('[data-open-tool="metro"]', '.session, .toolview, [data-tool="metro"]');
  await ctx.close();
  return out;
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const runs = [];
for (let i = 0; i < RUNS; i++) runs.push(await startup(browser));
const keys = ['readyKB', 'readyJsKB', 'fcp', 'lcp', 'dcl', 'tReady', 'ltN', 'ltSum', 'ltMax', 'script', 'layout', 'style', 'jsCount', 'jsKB', 'allKB', 'heap', 'nodes'];
const summary = Object.fromEntries(keys.map((k) => [k, med(runs.map((r) => r[k]))]));
const inter = [];
for (let i = 0; i < Math.max(1, RUNS - 1); i++) inter.push(await interactions(browser));
const ik = (get) => med(inter.map(get));
console.log(JSON.stringify({ url: URL_, glass: GLASS, runs: RUNS, startup: summary, big: runs[0].big,
  songs: { rows: inter[0].songRows, scroller: inter[0].scroller, nodes: inter[0].nodes, p50: ik((o) => o.scroll.p50), p95: ik((o) => o.scroll.p95), max: ik((o) => o.scroll.max), layoutMs: ik((o) => o.scroll.layoutMs), styleMs: ik((o) => o.scroll.styleMs), scriptMs: ik((o) => o.scroll.scriptMs) },
  idle: inter[0].idle, libOpen: { ms: ik((o) => o.libOpen.ms), longMs: ik((o) => o.libOpen.lt) },
  toolsTab: { ms: ik((o) => o.toolsTab.ms), longMs: ik((o) => o.toolsTab.lt) }, openMetro: { ms: ik((o) => o.openMetro.ms), longMs: ik((o) => o.openMetro.lt) }, tabs: inter[0].tabs, dbg: inter[0].dbg }, null, 1));
await browser.close();
