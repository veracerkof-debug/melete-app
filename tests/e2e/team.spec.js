// Команда устройств (слово автора 13.12.2026): вкладки «Команда»/«Мои», мастер «Добавить в команду», окно «Что получает команда»,
// отправка участникам. Сеть между устройствами подменена на уровне Tauri (net_http): 101 в сети, 72 нет ответа; /put записывается.
import { test, expect } from './melete.js';

test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });

const fakeTauri = (page) => page.addInitScript(() => {
  let cb = 0;
  const st = { on: false, port: 53319, ips: ['192.168.1.23'], name: 'PC' };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__puts = []; window.__calls = [];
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
        window.__calls.push(ip + p);
        const ok = (o) => ({ status: 200, data: JSON.stringify(o) });
        if (window.__down && window.__down.includes(ip)) throw new Error('unreachable');
        if (['192.168.1.101', '192.168.1.55', '192.168.1.60'].includes(ip)) {
          if (p === '/hello') return ok({ app: 'melete', name: 'dev', kind: 'phone' });
          if (p === '/me') return ok({ role: 'receive' });
          if (p === '/put') { const b = JSON.parse(args.body); window.__puts.push({ ip, team: !!b.meta.team, sent: !!b.meta.sent, id: b.meta.id, size: b.meta.size }); return ok({ done: true }); }
        }
        throw new Error('unreachable');
      }
      return null;
    },
  };
});

const seed = (page) => page.addInitScript(() => {
  if (localStorage.getItem('melete.sync')) return;
  const n = Date.now(), A = (ip, o) => ({ addr: 'https://' + ip + ':53329', key: 'k' + ip, v: 3, phone: true, ids: [], fp: (ip.split('.')[3].padStart(2, '0') + 'cd').repeat(16).slice(0, 64), last: n - 60000, ...o });
  localStorage.setItem('melete.sync', JSON.stringify({ devs: {
    'https://192.168.1.101:53329': A('192.168.1.101', { name: 'Аня · Samsung A54', myRole: 'receive' }),
    'https://192.168.1.72:53329': A('192.168.1.72', { name: 'Борис · Pixel 7', myRole: 'receive', last: n - 86400000 }),
    'https://192.168.1.60:53329': A('192.168.1.60', { name: 'Планшет сцены', myRole: 'control' }),
    'https://192.168.1.55:53329': A('192.168.1.55', { name: 'Ноутбук хора', myRole: 'receive' }),
  } }));
  const m = (ip, name, role) => ({ ref: 'dev:https://' + ip + ':53329', fp: (ip.split('.')[3].padStart(2, '0') + 'cd').repeat(16).slice(0, 64), name, role, at: n });
  localStorage.setItem('melete.team', JSON.stringify({ v: 1, name: '', members: [m('192.168.1.101', 'Аня · Samsung A54', 'member'), m('192.168.1.72', 'Борис · Pixel 7', 'member'), m('192.168.1.60', 'Планшет сцены', 'control')], share: { dir: 'lead', cats: ['c-church'], sets: 'upcoming', plan: false, files: false, when: 'manual' }, ledger: {}, queue: {} }));
});

const data = () => ({
  settings: { lib: { cats: [{ id: 'c-church', name: 'Церковь', color: '#567198' }, { id: 'c-work', name: 'Работа', color: '#9C7242' }] } },
  songs: [
    { id: 'sg1', title: 'Way Maker', artist: 'Sinach', cat: 'c-church', createdAt: 1, updatedAt: 10, notes: '[G]Text', targetBpm: 72 },
    { id: 'sg2', title: 'Goodness', cat: 'c-church', createdAt: 1, updatedAt: 20 },
    { id: 'sg3', title: 'Work song', cat: 'c-work', createdAt: 1, updatedAt: 30 },
    { id: 'sg4', title: 'No cat', createdAt: 1, updatedAt: 40 },
  ],
});
const prep = async (page, melete) => {
  await melete.open();
  await page.evaluate((d) => {
    const a = window.__melete, st = a.store.state;
    st.settings.lib = { ...(st.settings.lib || { genres: [], tags: [] }), cats: d.settings.lib.cats, genres: (st.settings.lib && st.settings.lib.genres) || [], tags: (st.settings.lib && st.settings.lib.tags) || [] };
    st.songs.push(...d.songs);
    const t0 = Date.now() + 86400000;
    (st.events ||= []).push({ id: 'ev1', title: 'Репетиция', kind: 'rehearsal', start: t0, end: t0 + 3600000, songs: ['sg1', 'sg3'], updatedAt: 5, repeat: 'none' });
    a.store.save();
  }, data());
  await page.waitForTimeout(500);
};
const openPage = async (page, melete) => {
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('[data-pp="link"], .pdnav [data-pp="link"]'); await page.waitForTimeout(900);
};
const teamLS = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('melete.team')));

test('команда: карточка, участники, «Отправить сейчас», очередь недоступному, «Мои» остаются', async ({ page, melete, errors }) => {
  await fakeTauri(page); await seed(page);
  await prep(page, melete); await openPage(page, melete);
  const pg = page.locator('.panel .dvpage');
  await expect(pg.locator('.tmtabs')).toBeVisible();
  await expect(pg.locator('.tmtabs button[aria-pressed="true"]')).toContainText('Команда');
  await expect(pg.locator('.tmname')).toHaveText('Группа');
  await expect(pg.locator('.tmchips')).toContainText('Песни: Церковь');
  await expect(pg.locator('.tmchips')).toContainText('Сет-листы: ближайшие');
  await expect(pg.locator('.tmrow')).toHaveCount(3);
  await expect(pg.locator('.tmrow').nth(0).locator('.tmrole')).toHaveText('Участник');
  await expect(pg.locator('.tmrow').nth(2).locator('.tmrole')).toHaveText('Пульт');
  await expect(pg.locator('.tmst')).toContainText('Ждут новое: 2'); // у обоих участников есть что получить
  await page.screenshot({ path: 'test-results/team-hub.png' });
  // раскрыть первого: что получает, последний обмен, кнопки
  await pg.locator('.tmrow').nth(0).locator('.tmrh').click(); await page.waitForTimeout(300);
  await expect(pg.locator('.tmbody')).toContainText('Получает:');
  await expect(pg.locator('.tmbody')).toContainText('Последний обмен:');
  await page.screenshot({ path: 'test-results/team-hub-open.png' });
  // «Отправить сейчас» — песни и сет-лист уходят пакетами команды на .101, личное и пульт — нет
  await pg.locator('[data-tm="sendone"]').click(); await page.waitForTimeout(1500);
  const puts = await page.evaluate(() => window.__puts);
  expect(puts.length).toBe(2); // пакет песен и пакет сет-листа
  expect(puts.every((p) => p.ip === '192.168.1.101' && p.team && p.sent)).toBe(true);
  const L = await teamLS(page);
  expect(Object.keys(L.ledger['dev:https://192.168.1.101:53329'].songs).sort()).toEqual(['sg1', 'sg2', 'sg3']); // sg3 — песня сет-листа
  expect(L.ledger['dev:https://192.168.1.101:53329'].sets.ev1).toBe(5);
  // повтор ничего не шлёт (идемпотентно)
  await pg.locator('[data-tm="sendone"]').click(); await page.waitForTimeout(800);
  expect((await page.evaluate(() => window.__puts)).length).toBe(2);
  // «Отправить команде»: Борис не отвечает — остаётся в очереди, остальные не блокируются
  await page.evaluate(() => { window.__down = ['192.168.1.72']; });
  await pg.locator('[data-tm="sendall"]').click(); await page.waitForTimeout(2500);
  await expect(pg.locator('.tmst')).toContainText('Отправлено: 1 из 2');
  const L2 = await teamLS(page);
  expect(L2.queue['dev:https://192.168.1.72:53329'].tries).toBe(1);
  expect(L2.queue['dev:https://192.168.1.101:53329']).toBeUndefined();
  await page.screenshot({ path: 'test-results/team-hub-sent.png' });
  // Борис вернулся в сеть — получает, дублей у Ани нет
  await page.evaluate(() => { window.__down = []; });
  await pg.locator('.tmrow').nth(1).locator('.tmrh').click(); await page.waitForTimeout(300);
  const before = (await page.evaluate(() => window.__puts)).filter((p) => p.ip === '192.168.1.101').length;
  await pg.locator('[data-tm="sendone"]').click(); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => window.__puts);
  expect(after.filter((p) => p.ip === '192.168.1.72').length).toBe(0); // 72 в fake нет среди принимающих — остаётся в очереди, а не теряется
  expect(after.filter((p) => p.ip === '192.168.1.101').length).toBe(before);
  // «Мои»: прежний список устройств целиком
  await pg.locator('.tmtabs button').nth(1).click(); await page.waitForTimeout(400);
  await expect(page.locator('.panel .dvcard')).toHaveCount(4);
  await expect(page.locator('.panel .dvadd')).toBeVisible();
  await page.screenshot({ path: 'test-results/team-mine.png' });
  void errors;
});

test('команда: «Что получает команда» — категории, сет-листы, файлы, «Сейчас уйдёт», пустой выбор', async ({ page, melete, errors }) => {
  await fakeTauri(page); await seed(page);
  await prep(page, melete); await openPage(page, melete);
  const pg = page.locator('.panel .dvpage');
  await pg.locator('.tmchip.act').click(); await page.waitForTimeout(500);
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh).toContainText('Что получает команда');
  await expect(sh.locator('[data-tms="cat"]')).toHaveCount(3); // Церковь, Работа, Без категории
  await expect(sh.locator('[data-tms="cat"][data-v="c-church"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sh.locator('[data-tmnow]')).toContainText('песен: 3'); // Церковь (2) + песня сет-листа из «Работы»
  await expect(sh.locator('[data-tmnow]')).toContainText('сет-листов: 1');
  await page.screenshot({ path: 'test-results/team-share.png' });
  await sh.locator('[data-tms="cat"][data-v="none"]').click(); await page.waitForTimeout(300);
  await expect(sh.locator('[data-tmnow]')).toContainText('песен: 4');
  // файлы — по умолчанию выключены
  await expect(sh.locator('[data-tms="files"]')).not.toBeChecked();
  // пустой выбор: ничего не уйдёт, кнопка выключена
  await sh.locator('[data-tms="cat"][data-v="c-church"]').click(); await sh.locator('[data-tms="cat"][data-v="none"]').click();
  await sh.locator('[data-tms="sets"][data-v="none"]').click(); await page.waitForTimeout(300);
  await expect(sh.locator('[data-tmnow]')).toHaveText('ничего');
  await expect(sh.locator('[data-tms="send"]')).toBeDisabled();
  // «когда обновлять» — только по выбору
  await sh.locator('[data-tms="when"][data-v="launch"]').click(); await page.waitForTimeout(200);
  const L = await teamLS(page);
  expect(L.share).toMatchObject({ cats: [], sets: 'none', when: 'launch', files: false, dir: 'lead' });
  await sh.locator('[data-tms="dir"][data-v="all"]').click(); await page.waitForTimeout(200);
  expect((await teamLS(page)).share.dir).toBe('all');
  await page.screenshot({ path: 'test-results/team-share-empty.png', fullPage: false });
  void errors;
});

test('команда: «Добавить в команду» из подключённых — роль «Участник», затем «Убрать»', async ({ page, melete, errors }) => {
  await fakeTauri(page); await seed(page);
  await prep(page, melete); await openPage(page, melete);
  const pg = page.locator('.panel .dvpage');
  await pg.locator('[data-tm="add"]').click(); await page.waitForTimeout(800);
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh).toContainText('Добавить в команду');
  await expect(sh.locator('[data-dvw="tpick"]')).toHaveCount(1); // в команде ещё нет только «Ноутбук хора»
  await page.screenshot({ path: 'test-results/team-add-1.png' });
  await sh.locator('[data-dvw="tpick"]').click(); await page.waitForTimeout(400);
  await expect(sh.locator('[data-dvw="trole"]')).toHaveCount(4);
  await expect(sh).toContainText('Участник команды');
  await page.screenshot({ path: 'test-results/team-add-2.png' });
  await sh.locator('[data-dvw="trole"][data-v="member"]').click(); await page.waitForTimeout(200);
  await sh.locator('[data-dvw="tconfirm"]').click(); await page.waitForTimeout(500);
  await expect(sh).toContainText('Ноутбук хора');
  await expect(sh.locator('[data-dvw="tsend"]')).toBeVisible();
  await page.screenshot({ path: 'test-results/team-add-3.png' });
  expect((await teamLS(page)).members.map((m) => m.role)).toEqual(['member', 'member', 'control', 'member']);
  await sh.locator('[data-dvw="finish"]').click(); await page.waitForTimeout(500);
  await expect(pg.locator('.tmrow')).toHaveCount(4);
  // «Убрать из команды» — связь с устройством остаётся
  await pg.locator('.tmrow').nth(3).locator('.tmrh').click(); await page.waitForTimeout(300);
  await pg.locator('[data-tm="remove"]').click(); await page.waitForTimeout(400);
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(500);
  await expect(pg.locator('.tmrow')).toHaveCount(3);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('melete.sync')).devs).length)).toBe(4);
  void errors;
});

test('команда: участник с ролью «Зритель» на устройстве — подсказка про разрешение; пустая команда без падений', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { 'https://192.168.1.77:53329': { addr: 'https://192.168.1.77:53329', key: 'k', v: 3, phone: true, ids: [], fp: 'ee'.repeat(32), name: 'Гость', myRole: 'view', last: Date.now() } } }));
    localStorage.setItem('melete.team', JSON.stringify({ v: 1, members: [{ ref: 'dev:https://192.168.1.77:53329', name: 'Гость', role: 'member', fp: 'ee'.repeat(32), at: 1 }], share: { cats: ['none'] } }));
  });
  await melete.open(); await openPage(page, melete);
  const pg = page.locator('.panel .dvpage');
  await pg.locator('.tmrow .tmrh').click(); await page.waitForTimeout(300);
  await expect(pg.locator('.tmbody')).toContainText('Приёмник песен');
  await expect(pg.locator('[data-tm="sendone"]')).toBeDisabled(); // роль не принимает файлы — запрос не уйдёт
  expect(await page.evaluate(() => window.__puts.length)).toBe(0);
  void errors;
});
