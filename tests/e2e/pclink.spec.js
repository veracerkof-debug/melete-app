// Обмен файлами телефон ↔ компьютер (14.12.2026): две вкладки в одном браузере — «телефон» (A) и «компьютер» (B), обе с
// поддельным Tauri. Сеть между ними — мост: net_http вкладки A передаёт запрос прямо в обработчик сервера вкладки B
// (app.syncSrv.serve — тот же путь, что у событий Tauri), без настоящего TLS. Проверяется: выбор устройства, «Принять файлы?»
// на B, несколько файлов, прогресс до «Отправлено», файлы в медиатеке B; отказ на B — «Отклонено» на A; незнакомый ключ не проходит.
import { test, expect, helpers } from './melete.js';

test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });

const NOISE = /favicon|Autoplay|DevTools|preload|sw\.js|Deprecat|ERR_BLOCKED_BY_CLIENT|AudioContext was not allowed/i;
const ADDR = 'https://192.168.1.77:53329';

// Tauri-заглушка; net_http уходит в window.__peer (мост к вкладке B), если он есть
const fakeTauri = (page) => page.addInitScript(() => {
  let cb = 0;
  const st = { on: false, port: 53319, ips: ['192.168.1.23'], name: 'PC' };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb, unregisterCallback: () => {}, convertFileSrc: (p) => p,
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    invoke: async (cmd, args) => {
      if (cmd === 'sync_start') { st.on = true; return st; }
      if (cmd === 'sync_status') return st;
      if (cmd === 'sync_stop') { st.on = false; return null; }
      if (cmd === 'guest_status') return { on: false, ips: st.ips, name: 'PC', port: 53320 };
      if (cmd === 'localsend_status') return { on: false, ips: st.ips, alias: 'Melete · PC' };
      if (cmd === 'startup_files') return [];
      if (cmd === 'net_http') {
        if (!window.__peer) throw new Error('unreachable');
        const r = await window.__peer({ method: args.method, url: args.url, key: args.key, body: args.body || '' });
        if (!r) throw new Error('unreachable');
        return r;
      }
      return null;
    },
  };
});

// A: компьютер B в «Моих устройствах», моя роль там «Приём» (можно слать файлы)
const seedA = (page) => page.addInitScript((addr) => {
  if (localStorage.getItem('melete.sync')) return;
  localStorage.setItem('melete.sync', JSON.stringify({ devs: { [addr]: { addr, key: 'kA-secret', v: 3, phone: false, ids: [], fp: 'ab'.repeat(32), name: 'Студийный ПК', myRole: 'receive', last: Date.now() - 60000 } } }));
}, ADDR);
// B: устройство A сопряжено с ролью «Владелец»
const seedB = (page) => page.addInitScript(() => {
  if (localStorage.getItem('melete.sync')) return;
  localStorage.setItem('melete.sync', JSON.stringify({ peers: { 'kA-secret': { name: 'Телефон Ани', role: 'own', at: Date.now() - 60000 } } }));
});

// Мост A → B: запрос в обработчик сервера вкладки B, ответ — как у net_http ({ status, data })
const bridge = (pageA, pageB) => pageA.exposeFunction('__peer', (r) => pageB.evaluate(async (r) => {
  const srv = window.__melete && window.__melete.syncSrv;
  if (!srv || !srv.serve) return null;
  const res = await srv.serve({ method: r.method, url: r.url, key: r.key, raw: new TextEncoder().encode(r.body || '') });
  return { status: res.status, data: JSON.stringify(res.json || {}) };
}, r));

const twoPages = async (page, browser, baseURL) => {
  const ctxB = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'ru-RU', hasTouch: true });
  const pageB = await ctxB.newPage();
  const errB = [];
  pageB.on('pageerror', (e) => errB.push('B page: ' + e.message));
  pageB.on('console', (m) => { if (m.type() === 'error') { const t = m.text(); if (!NOISE.test(t)) errB.push('B console: ' + t.slice(0, 300)); } });
  await fakeTauri(page); await seedA(page);
  await fakeTauri(pageB); await seedB(pageB);
  await helpers(pageB).open();
  await helpers(page).open();
  await bridge(page, pageB);
  return { ctxB, pageB, errB };
};

// Начать отправку на A: два файла (запись и PDF) — шторка «Отправить на устройство»
const startSend = (page) => page.evaluate(async () => {
  const [{ sendItems }, { fileItem }] = await Promise.all([import('/src/core/screens/sendto.js'), import('/src/core/xsend.js')]);
  const big = new Uint8Array(300 * 1024).map((_, i) => i % 251);
  const files = [new File([big], 'demo take.wav', { type: 'audio/wav', lastModified: 1 }), new File(['%PDF-1.4 test'], 'Way Maker.pdf', { type: 'application/pdf', lastModified: 2 })];
  sendItems(window.__melete, files.map(fileItem));
});

test('файлы: A выбирает устройство, B принимает, оба файла в медиатеке B', async ({ page, browser, baseURL, errors }) => {
  const { ctxB, pageB, errB } = await twoPages(page, browser, baseURL);
  await startSend(page);
  await expect(page.locator('[data-xfto]')).toHaveCount(1);
  await expect(page.locator('[data-xfto]')).toContainText('Студийный ПК');
  await page.locator('[data-xfto]').click();
  await expect(page.locator('[data-xfst="wait"]')).toBeVisible();
  // B: «Принять файлы?» — от кого и что
  await expect(pageB.locator('[data-xifrom]')).toContainText('Телефон Ани');
  await expect(pageB.locator('[data-xif]')).toHaveCount(2);
  await pageB.locator('[data-xi="yes"]').first().click();
  await expect(page.locator('[data-xfst="done"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-xff="done"]')).toHaveCount(2);
  await expect(pageB.locator('[data-xist="done"]')).toBeVisible();
  const lib = await pageB.evaluate(() => ({ audio: window.__melete.files.list('audio').map((r) => r.name), tab: window.__melete.files.list('tab').map((r) => r.name) }));
  expect(lib.audio.some((n) => /demo take/.test(n))).toBe(true);
  expect(lib.tab.some((n) => /Way Maker/.test(n))).toBe(true);
  await ctxB.close();
  expect(errB).toEqual([]);
  expect(errors).toEqual([]);
});

test('файлы: B отклоняет — у A «Отклонено», в медиатеке B ничего нового', async ({ page, browser, baseURL, errors }) => {
  const { ctxB, pageB, errB } = await twoPages(page, browser, baseURL);
  const before = await pageB.evaluate(() => window.__melete.files.list('audio').length);
  await startSend(page);
  await page.locator('[data-xfto]').click();
  await pageB.locator('[data-xi="no"]').first().click();
  await expect(page.locator('[data-xfst="declined"]')).toBeVisible({ timeout: 15000 });
  expect(await pageB.evaluate(() => window.__melete.files.list('audio').length)).toBe(before);
  // незнакомый ключ — отказ, окно на B не появляется
  const r = await pageB.evaluate(async () => (await window.__melete.syncSrv.serve({ method: 'POST', url: 'https://x/melete/v1/x/offer', key: 'stranger', raw: new TextEncoder().encode('{}') })).status);
  expect(r).toBe(401);
  await expect(pageB.locator('[data-xi="yes"]')).toHaveCount(0);
  await ctxB.close();
  expect(errB).toEqual([]);
  expect(errors).toEqual([]);
});
