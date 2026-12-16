// Слои с размытием фона (backdrop-filter) на типичных экранах при включённом стекле (docs/tech/performance.md, «120 Гц и плавность»).
//   npx vite preview --port 4173 --host 127.0.0.1 &
//   PW_CHROMIUM=/opt/pw-browsers/chromium node tools/perf-layers.mjs [url]
// Печатает по вкладкам: сколько элементов в видимой области имеют backdrop-filter, и кадры (p50/p95, мс) при прокрутке на CPU ×4.
import { chromium } from '@playwright/test';

const URL_ = process.argv.find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:4173/';
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const songs = Array.from({ length: 400 }, (_, i) => ({ id: 'p' + i, title: 'Песня ' + i, artist: 'А' + (i % 37), created: 1760000000000 + i, createdAt: 1760000000000 + i, difficulty: 1 + (i % 5), notes: 'Куплет' }));

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ru-RU' });
await ctx.addInitScript((s) => {
  try {
    if (!localStorage.getItem('practice.v1')) localStorage.setItem('practice.v1', JSON.stringify({ version: 1, sessions: [], updatedAt: 0, songs: s,
      settings: { goalMin: 300, days: [1, 1, 1, 1, 1, 0, 0], theme: 'system', scale: '5', updatedAt: 0, warmUp: false, toolsTab: { order: [], off: [] }, configured: true, tosOk: '2026-10-14.1', lang: 'ru', helpOff: true, uiScale: 1, glass: true, profile: { name: 'A', instruments: ['guitar'], level: 'amateur', priorHours: 0, createdAt: 1760000000000 } } }));
  } catch {}
}, songs);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.goto(URL_, { waitUntil: 'load' });
await page.waitForSelector('.tabbar .tab', { timeout: 60000 });
await page.waitForTimeout(1500);

const count = () => page.evaluate(() => {
  let n = 0; const vh = innerHeight;
  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e), b = cs.backdropFilter || cs.webkitBackdropFilter;
    if (b && b !== 'none') { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh) n++; }
  }
  return n;
});
const frames = (ms) => page.evaluate((ms) => new Promise((ok) => {
  const f = []; let l = 0, t0 = 0;
  const el = document.querySelector('.panel, .tview, main') || document.scrollingElement;
  const tick = (t) => { if (l) f.push(t - l); l = t; if (!t0) t0 = t; if (t - t0 < ms) { el.scrollTop += 14; requestAnimationFrame(tick); } else ok(f); };
  requestAnimationFrame(tick);
}), ms);

const out = {};
const n = (await page.$$('.tabbar .tab')).length;
for (let i = 0; i < n; i++) {
  const tab = (await page.$$('.tabbar .tab'))[i];
  const name = ((await tab.innerText()).trim() || 'tab' + i);
  await tab.click(); await page.waitForTimeout(700);
  const f = await frames(1500);
  out[name] = { layers: await count(), p50: +pct(f, 0.5).toFixed(1), p95: +pct(f, 0.95).toFixed(1) };
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
