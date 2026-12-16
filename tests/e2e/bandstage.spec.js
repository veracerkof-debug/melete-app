// Сцена группы (слово автора 14.12.2026): в «Команде» включается «Вести сцену», лидер открывает сцену сет-листа — его песня, темп
// и тональность уходят участникам (POST /melete/v1/live по каналу сопряжения), полоса сверху показывает, сколько на связи;
// лидер листает — участникам сразу новое состояние. Сеть подменена на уровне Tauri (net_http).
import { test, expect } from './melete.js';

test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });

const fakeTauri = (page) => page.addInitScript(() => {
  let cb = 0;
  const st = { on: false, port: 53319, ips: ['192.168.1.23'], name: 'PC' };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__live = [];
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
        const u = new URL(args.url), ip = u.hostname, p = u.pathname.replace('/melete/v1', '');
        const ok = (o) => ({ status: 200, data: JSON.stringify(o) });
        if (ip === '192.168.1.101') {
          if (p === '/hello') return ok({ app: 'melete', name: 'dev', kind: 'phone' });
          if (p === '/me') return ok({ role: 'receive' });
          if (p === '/live') { const b = JSON.parse(args.body); window.__live.push({ ip, i: b.i, end: !!b.end, bpm: b.items ? b.items[b.i].bpm : null }); return ok({ ok: true }); }
        }
        throw new Error('unreachable');
      }
      return null;
    },
  };
});

const seed = (page) => page.addInitScript(() => {
  if (localStorage.getItem('melete.sync')) return;
  const n = Date.now(), fp = (ip) => (ip.split('.')[3].padStart(2, '0') + 'cd').repeat(16).slice(0, 64);
  const A = (ip, o) => ({ addr: 'https://' + ip + ':53329', key: 'k' + ip, v: 3, phone: true, ids: [], fp: fp(ip), last: n - 60000, ...o });
  localStorage.setItem('melete.sync', JSON.stringify({ devs: {
    'https://192.168.1.101:53329': A('192.168.1.101', { name: 'Барабанщик', myRole: 'receive' }),
    'https://192.168.1.72:53329': A('192.168.1.72', { name: 'Басист', myRole: 'receive' }),
  } }));
  const m = (ip, name) => ({ ref: 'dev:https://' + ip + ':53329', fp: fp(ip), name, role: 'member', at: n });
  localStorage.setItem('melete.team', JSON.stringify({ v: 1, name: '', members: [m('192.168.1.101', 'Барабанщик'), m('192.168.1.72', 'Басист')], share: { dir: 'lead', cats: [], sets: 'upcoming', plan: false, files: false, when: 'manual' }, ledger: {}, queue: {} }));
});

test('сцена группы: «Вести сцену», лидер листает — участнику уходит песня и темп, полоса «на связи»', async ({ page, melete, errors }) => {
  await fakeTauri(page); await seed(page);
  await melete.open();
  await page.evaluate(() => {
    const a = window.__melete, st = a.store.state, t0 = Date.now() + 3600000;
    st.songs.push({ id: 'sg1', title: 'Way Maker', createdAt: 1, updatedAt: 10, notes: '[G]Text' }, { id: 'sg2', title: 'Goodness', createdAt: 1, updatedAt: 20, notes: '[D]Text' });
    (st.events ||= []).push({ id: 'ev1', title: 'Воскресенье', kind: 'rehearsal', start: t0, end: t0 + 3600000, songs: ['sg1', 'sg2'], stage: { sg1: { bpm: 72 }, sg2: { bpm: 128 } }, updatedAt: 5, repeat: 'none' });
    a.store.save();
  });
  await page.waitForTimeout(400);
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('[data-pp="link"], .pdnav [data-pp="link"]'); await page.waitForTimeout(900);
  const live = page.locator('.panel .dvpage [data-tm="live"]');
  await expect(live).toBeAttached();
  await live.check({ force: true }); await page.waitForTimeout(300);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.team')).live)).toBe(true);
  await page.screenshot({ path: 'test-results/band-team.png' });
  await page.evaluate(() => import('/src/core/screens/stage.js').then((m) => m.openStage(window.__melete, 'ev1', 0)));
  await page.waitForTimeout(1200);
  await expect(page.locator('.bandbar')).toContainText('на связи 1 из 2'); // Басист не в сети — сцена от этого не встаёт
  expect(await page.evaluate(() => window.__live.at(-1))).toMatchObject({ ip: '192.168.1.101', i: 0, bpm: 72 });
  await page.screenshot({ path: 'test-results/band-stage.png' });
  await page.evaluate(() => import('/src/core/screens/stage.js').then((m) => m.stageNow().goTo(1)));
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__live.at(-1))).toMatchObject({ i: 1, bpm: 128 });
  await page.evaluate(() => import('/src/core/screens/stage.js').then((m) => m.stageNow().close(true)));
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__live.at(-1).end)).toBe(true);
  await expect(page.locator('.bandbar')).toHaveCount(0);
  void errors;
});
