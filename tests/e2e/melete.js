// Общее для сквозных проверок: приложение с готовым профилем (без регистрации и соглашения), сбор ошибок
// страницы и консоли, свободная сессия с нужными окнами, жесты пальцем (CDP) и удержание.
import { test as base, expect } from '@playwright/test';

export { expect };

// Шум браузера, который не считается ошибкой приложения
const NOISE = /favicon|Autoplay|DevTools|preload|sw\.js|Deprecat|ERR_BLOCKED_BY_CLIENT|AudioContext was not allowed/i;

export const test = base.extend({
  // errors — собранные ошибки; в конце каждого теста их не должно быть
  errors: async ({ page }, use) => {
    const list = [];
    // стек ошибки страницы — в вывод теста (в списке только сообщение): по нему видно, где упало, без трассы (20.12.2026)
    page.on('pageerror', (e) => { list.push('page: ' + e.message); console.log('pageerror: ' + String(e.stack || e.message).split('\n').slice(0, 6).join(' | ')); });
    page.on('console', (m) => { if (m.type() === 'error') { const t = m.text(); if (!NOISE.test(t)) list.push('console: ' + t.slice(0, 300)); } });
    await use(list);
    expect(list, 'ошибки страницы и консоли').toEqual([]);
  },
  // melete — помощники поверх страницы
  melete: async ({ page }, use) => {
    await use(helpers(page));
  },
});

export const sleep = (page, ms) => page.waitForTimeout(ms);

export function helpers(page) {
  const h = {
    // Открыть приложение с настроенным профилем. opts: { mono, songs, settings (в settings), tools (в practice.v1.tools), fresh }
    async open({ mono = false, songs = [], settings = {}, tools = null, fresh = false } = {}) {
      await page.goto('/');
      await page.waitForTimeout(600);
      if (fresh) return;
      const ver = await page.evaluate(async () => (await import('/src/core/legal.js')).TOS_VER);
      await page.evaluate(({ ver, mono, songs, settings, tools }) => {
        const s = JSON.parse(localStorage.getItem('practice.v1') || '{"settings":{}}');
        s.settings = s.settings || {};
        // первый заход на страницу (goto выше) уже прогнал шаг studioOff (migrate.js) и выключил студию; в проверках она включена —
        // как и задумано флагом studioOffDone (20.12.2026). Проверка «выключена по умолчанию» передаёт studioOffDone: false

        Object.assign(s.settings, { studioOffDone: true, sesDefV: 2, warmUp: false, toolsTab: { order: [], off: [] }, configured: true, tosOk: ver, lang: 'ru', helpOff: true, calmView: false, uiScale: 1, profile: { name: 'A', instruments: ['guitar'], level: 'amateur', priorHours: 0, createdAt: 1760000000000 } }, mono ? { uiStyle: 'mono' } : {}, settings);
        // первая загрузка страницы уже прошла миграции и выключила «Студию» (шаг studioOff, 19.12.2026); проверкам студия нужна
        // включённой — снимаем этот след, если проверка не смотрит саму миграцию (studioOffDone: false) и не задала off сама (20.12.2026)
        if (settings.studioOffDone !== false && !('off' in settings) && s.settings.off) delete s.settings.off.studio;
        s.songs = songs;
        localStorage.setItem('practice.v1', JSON.stringify(s));
        if (tools) { const d = JSON.parse(localStorage.getItem('practice.v1.tools') || '{}'); localStorage.setItem('practice.v1.tools', JSON.stringify(Object.assign(d, tools))); }
      }, { ver, mono, songs, settings, tools });
      await page.reload();
      await page.waitForTimeout(1200);
    },
    // Настройки инструментов на устройстве (practice.v1.tools) — слить и перезагрузить
    async tools(patch) {
      await page.evaluate((patch) => { const d = JSON.parse(localStorage.getItem('practice.v1.tools') || '{}'); localStorage.setItem('practice.v1.tools', JSON.stringify(Object.assign(d, patch))); }, patch);
      await page.reload();
      await page.waitForTimeout(900);
    },
    // Открыть инструмент из вкладки «Инструменты»; отдел объединённого инструмента (beat, vocal, looper, book, theremin) — через плитку группы и переключатель
    async openTool(id) {
      const REP = { beat: 'ear', vocal: 'ear', looper: 'studio', book: 'theory', theremin: 'glider' };
      // у новичка вкладки «Инструменты» нет (10.12.2026): плитки на «Сегодня», остальное — открывается самим приложением
      if (await page.locator('.tabbar .bgtab').count()) { await page.evaluate(async (x) => (await import('/src/core/screens/tools.js')).openToolView(window.__melete, x, () => {}), id); await page.waitForTimeout(1200); return; }
      // тренажёры (слух, ритм, вокал, аккорды, гаммы) — своя вкладка «Тренажёры» (12.12.2026): открываются плиткой оттуда, отдел — через переключатель
      // «Блокнот» — самая левая вкладка (12.12.2026), не плитка «Инструментов»
      if (id === 'notebook') { await h.tab('notebook'); await page.waitForTimeout(700); return; }
      if (['ear', 'beat', 'vocal', 'chords', 'scales'].includes(id)) {
        await h.tab('train');
        await page.click('#main [data-open-tool="' + id + '"]'); await page.waitForTimeout(700);
        return;
      }
      await h.tab('tools');
      const rep = REP[id] || id;
      // у новичка во вкладке «Инструменты» — пять плиток (.bggrid), учебник открывается своей плиткой напрямую
      if (await page.locator('.bggrid').count()) { await page.click('.bggrid [data-open-tool="' + id + '"]'); await page.waitForTimeout(900); return; }
      await page.click('.tgrid [data-open-tool="' + rep + '"]'); await page.waitForTimeout(700);
      if (rep !== id) { await page.click('.tview [data-tv="grp"]'); await page.waitForTimeout(250); await page.click('[data-tv-grp="' + id + '"]'); await page.waitForTimeout(900); }
    },
    // Свободная сессия с окнами: layout — F | HH | QQ | SS, panes — идентификаторы модулей
    async free(layout, panes) {
      // тренажёры (слух, ритм, вокал) в свободной сессии не нужны (29.11.2026) — для них занятие с песней-заглушкой
      if (panes.some((p) => ['ear', 'beat', 'vocal'].includes(p))) return h.withSong(layout, panes);
      await h.tools({ wsMap: { free: { layout, panes, focus: 0, sub: {}, ratio: 0.5 } } });
      await page.waitForSelector('[data-act="free"]', { timeout: 10_000 });
      await page.evaluate(() => document.querySelector('[data-act="free"]')?.click());
      await page.waitForSelector('.session .pane', { timeout: 10_000 });
      await page.waitForTimeout(1200);
    },
    // Занятие с песней-заглушкой и нужными окнами (там есть и тренажёры)
    async withSong(layout, panes) {
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('practice.v1') || '{"settings":{}}');
        s.songs = s.songs || [];
        if (!s.songs.some((x) => x.id === 'zz-train')) s.songs.push({ id: 'zz-train', title: 'Занятие', artist: '', created: Date.now(), createdAt: Date.now(), difficulty: 3 });
        localStorage.setItem('practice.v1', JSON.stringify(s));
        localStorage.removeItem('melete.active'); localStorage.removeItem('practice.v1.active');
      });
      await h.tools({ wsMap: { 'song:zz-train': { layout, panes, focus: 0, sub: {}, ratio: 0.5 } } });
      await page.evaluate(() => window.__melete.startSession('song', 'zz-train'));
      await page.waitForSelector('.session .pane', { timeout: 10_000 });
      await page.waitForTimeout(1200);
    },
    // Нажатие по селектору через DOM (как касание без наведения)
    click: (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel),
    tab: async (id) => { await h.click('.tabbar [data-tab="' + id + '"]'); await page.waitForTimeout(500); },
    // Все инструменты (без вкладок и внутренних)
    modules: () => page.evaluate(async () => (await import('/src/modules/index.js')).modules.filter((m) => !m.tab && !m.inner).map((m) => m.id)),
    centre: (sel, fx = 0.5, fy = 0.5) => page.evaluate(({ sel, fx, fy }) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b ? [b.x + b.width * fx, b.y + b.height * fy] : null; }, { sel, fx, fy }),
    // Удержание (мышь), ms — дольше порога hold.js
    async hold(sel, ms = 650) {
      const c = await h.centre(sel);
      if (!c) throw new Error('нет ' + sel);
      await page.mouse.move(c[0], c[1]); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(400);
    },
    // Смахивание пальцем по элементу на dx, dy пикселей (события касания через CDP — как на телефоне)
    async swipe(sel, dx, dy = 0, { fx = 0.5, fy = 0.5, steps = 6 } = {}) {
      const c = await h.centre(sel, fx, fy);
      if (!c) throw new Error('нет ' + sel);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] });
      for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c[0] + (dx * i) / steps, y: c[1] + (dy * i) / steps }] }); await page.waitForTimeout(20); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await page.waitForTimeout(450);
    },
    // Два пальца по элементу: k > 1 — развести (в k раз), k < 1 — свести
    async spread(sel, k, { steps = 6 } = {}) {
      const c = await h.centre(sel, 0.5, 0.5);
      if (!c) throw new Error('нет ' + sel);
      const cdp = await page.context().newCDPSession(page);
      const pts = (d) => [{ x: c[0] - d, y: c[1], id: 1 }, { x: c[0] + d, y: c[1], id: 2 }];
      const d0 = k > 1 ? 30 : 110, d1 = d0 * k;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
      for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + ((d1 - d0) * i) / steps) }); await page.waitForTimeout(20); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await page.waitForTimeout(600);
    },
    text: (sel) => page.evaluate((s) => document.querySelector(s)?.textContent?.trim() ?? null, sel),
    count: (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel),
    settings: () => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1')).settings),
    toolsNow: () => page.evaluate(() => JSON.parse(localStorage.getItem('practice.v1.tools') || '{}')),
    // Проекты студии и лупера (с 12.11.2026 — в своей базе melete-proj, не в practice.v1): как их видит приложение
    projects: () => page.evaluate(async () => { const st = window.__melete.store; await st.ready; return JSON.parse(JSON.stringify(st.state.projects || [])); }),
    // Элементы шире окна (горизонтальное переполнение) — кроме прокручиваемых по горизонтали
    overflow: () => page.evaluate(() => {
      const W = innerWidth, bad = [];
      if (document.documentElement.scrollWidth > W + 1) bad.push('document ' + document.documentElement.scrollWidth);
      for (const e of document.querySelectorAll('body *')) {
        if (e.closest('[hidden], .sheet, .hmenu, canvas')) continue;
        const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        const r = e.getBoundingClientRect(); if (r.width === 0) continue;
        if (r.right > W + 2 && r.left < W) {
          const o = e.closest('[style*="overflow"], .scrollx, .tabbar .in, .hscroll'); if (o && getComputedStyle(o).overflowX !== 'visible') continue;
          const po = e.parentElement && getComputedStyle(e.parentElement).overflowX; if (po === 'auto' || po === 'scroll' || po === 'hidden') continue;
          bad.push(e.tagName + '.' + [...e.classList].slice(0, 2).join('.') + ' right=' + Math.round(r.right)); if (bad.length > 4) break;
        }
      }
      return bad;
    }),
    // Время кадра за n кадров: { med, p95, max } в мс
    frames: (n = 120) => page.evaluate((n) => new Promise((res) => { const ts = []; let last = performance.now(); const f = () => { const t = performance.now(); ts.push(t - last); last = t; if (ts.length < n) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res({ med: +ts[n >> 1].toFixed(1), p95: +ts[Math.floor(n * 0.95)].toFixed(1), max: +ts[n - 1].toFixed(1) }); } }; requestAnimationFrame(f); }), n),
  };
  return h;
}
