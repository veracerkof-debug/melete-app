// Экран «Устройства» (screens/devices.js, слово автора 28.11.2026): список «Мои устройства», шторка устройства, мастер
// «Подключить устройство», «Другие способы». В браузере сети нет: сопряжённые устройства подставляются в melete.sync,
// окно Windows — подменой Tauri (как в desk.spec.js).
import { test, expect } from './melete.js';

const fakeTauri = (page) => page.addInitScript(() => {
  let cb = 0;
  const st = { on: false, port: 53319, ips: ['192.168.1.23'], name: 'PC' };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} }; // закрытие экрана подключения выключает приём и снимает слушателей
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb, unregisterCallback: () => {}, convertFileSrc: (p) => p,
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    invoke: async (cmd) => {
      if (cmd === 'sync_start') { st.on = true; return st; }
      if (cmd === 'sync_status') return st;
      if (cmd === 'sync_stop') { st.on = false; return null; }
      if (cmd === 'guest_status') return { on: false, ips: st.ips, name: 'PC', port: 53320 };
      if (cmd === 'localsend_status') return { on: false, ips: st.ips, alias: 'Melete · PC' };
      if (cmd === 'startup_files') return [];
      return null;
    },
  };
});

const seed = (page) => page.addInitScript(() => {
  if (localStorage.getItem('melete.sync')) return;
  localStorage.setItem('melete.sync', JSON.stringify({
    pc: { addr: 'https://192.168.1.114:53329', key: 'k1', name: 'Студия', v: 3, fp: 'ab'.repeat(32), last: Date.now() - 5 * 60000 },
    devs: { 'https://192.168.1.126:53329': { addr: 'https://192.168.1.126:53329', key: 'k2', name: 'Pixel брата', phone: true, last: 0, ids: [], mode: { rc: true, sync: false } } },
  }));
});

const openPage = async (page, melete) => {
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('[data-pp="link"], .pdnav [data-pp="link"]'); await page.waitForTimeout(500);
};

test('устройства: пустой список и вход в мастер (окно компьютера)', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await melete.open();
  await openPage(page, melete);
  const pg = page.locator('.panel .dvpage');
  await expect(pg.locator('.dvempty')).toBeVisible();
  await expect(pg.locator('.dvadd')).toBeVisible();
  await page.screenshot({ path: 'test-results/devices-empty.png' });
  // «Принимать подключения» — переключатель на странице; «Другие способы» — строки
  await expect(pg.locator('[data-psw="syncSrv"]')).toHaveCount(1);
  await expect(pg.locator('[data-act="ens"]')).toHaveCount(1);
  // мастер — один экран (29.11.2026): «Код этого устройства» с QR сразу, приём включён, пока экран открыт; выбирать «показать / подключиться» не нужно
  await pg.locator('.dvadd').click(); await page.waitForTimeout(600);
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh.locator('.dvtile')).toHaveCount(0);
  // адрес на экране не показывается (23.12.2026): только по кнопке «Показать адрес для ручного ввода»
  await expect(sh.locator('.sypair')).not.toContainText('192.168.1.23');
  await sh.locator('[data-dvw="addr"]').click(); await page.waitForTimeout(200);
  await expect(sh.locator('.sypair')).toContainText('192.168.1.23');
  await expect(sh.locator('[data-mycode]')).toHaveText(/^\d{3} \d{3}$/);
  await expect(sh.locator('.syqr')).toBeVisible();
  await expect(sh.locator('.dvwait')).toBeVisible();
  await page.screenshot({ path: 'test-results/devices-wizard-show.png' });
  // «Другой способ»: адрес и код вручную; ввод не сбрасывается перерисовкой
  await sh.locator('[data-dvw="other"]').click(); await page.waitForTimeout(300);
  await expect(sh.locator('[data-dvin="addr"]')).toBeVisible();
  await expect(sh.locator('[data-dvin="code"]')).toBeVisible();
  await sh.locator('[data-dvin="addr"]').fill('192.168.1.99');
  await sh.locator('[data-dvin="code"]').fill('123456');
  await page.waitForTimeout(400);
  await expect(sh.locator('[data-dvin="addr"]')).toHaveValue('192.168.1.99');
  // закрыли экран — приём, включённый только на время подключения, выключается
  await page.locator('#sheetLayer [data-close]').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.sync') || '{}').syncOn)).not.toBe(true);
  void errors;
});

test('устройства: карточки, шторка устройства, режимы и «Забыть» (телефон)', async ({ page, melete, errors }) => {
  await seed(page);
  await melete.open();
  await openPage(page, melete);
  const cards = page.locator('.panel .dvcard');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Студия');
  await expect(cards.nth(0)).toContainText(/Синхронизировано [56] мин назад/);
  await expect(cards.nth(1)).toContainText('Pixel брата');
  await expect(cards.nth(1)).toContainText('Ещё не синхронизировалось');
  // у второго включён только «Пульт»: кнопка «Звук / пульт» есть, «Синхронизировать» нет
  await expect(cards.nth(1).locator('[data-dv="rc"]')).toHaveCount(1);
  await expect(cards.nth(1).locator('[data-dv="sync"]')).toHaveCount(0);
  await expect(cards.nth(0).locator('[data-dv="sync"]')).toHaveCount(1);
  // цели касания — не меньше 40 px
  for (const sel of ['.dvhead', '.dvbtn']) { const b = await cards.nth(0).locator(sel).first().boundingBox(); expect(b.height).toBeGreaterThanOrEqual(40); }
  await page.screenshot({ path: 'test-results/devices-list.png' });
  // шторка устройства: два переключателя, проверка связи, адрес, «Забыть»
  await cards.nth(1).locator('[data-dv="open"]').click(); await page.waitForTimeout(500);
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh.locator('[data-dvlm]')).toHaveCount(2);
  await expect(sh.locator('[data-dvrole-now]')).toHaveAttribute('data-dvrole-now', 'own'); // старое сопряжение без роли — «Моё устройство»
  await expect(sh.locator('[data-dvrole]')).toHaveCount(0); // роль у исходящего меняет то устройство, не здесь
  await expect(sh.locator('[data-dvs="check"]')).toBeVisible();
  await expect(sh).not.toContainText('192.168.1.126'); // адрес не на экране (23.12.2026)
  await page.screenshot({ path: 'test-results/devices-sheet.png' });
  // включить «Синхронизацию» — на карточке появится кнопка
  await sh.locator('[data-dvlm="sync"]').evaluate((el) => el.click()); await page.waitForTimeout(300);
  await page.locator('#sheetLayer [data-close]').first().click(); await page.waitForTimeout(500);
  await expect(cards.nth(1).locator('[data-dv="sync"]')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.sync')).devs['https://192.168.1.126:53329'].mode)).toEqual({ rc: true, sync: true });
  // «Забыть» с подтверждением
  await cards.nth(1).locator('[data-dv="open"]').click(); await page.waitForTimeout(500);
  await page.locator('#sheetLayer [data-dvs="forget"]').click(); await page.waitForTimeout(400);
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.panel .dvcard')).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('melete.sync')).devs || {}).length)).toBe(0);
  void errors;
});

// без `errors`: попытка достучаться до адреса из браузера упирается в CSP — это и есть «не отвечает», шум консоли здесь ожидаем
test('устройства: нет ответа — «Не в сети · был …»; «Проверить связь» не падает без сети', async ({ page, melete }) => {
  await seed(page);
  await melete.open();
  await openPage(page, melete);
  // проверка связи в браузере не достучится до адреса — устройство помечается «не отвечает», и объясняется почему
  await page.locator('.panel .dvcard').first().locator('[data-dv="open"]').click(); await page.waitForTimeout(500);
  await page.locator('#sheetLayer [data-dvs="check"]').click();
  await page.waitForSelector('#sheetLayer .dvhint', { timeout: 15000 });
  await page.locator('#sheetLayer [data-close]').first().click(); await page.waitForTimeout(500);
  const first = page.locator('.panel .dvcard').first();
  await expect(first).toContainText('Не в сети · был');
  await expect(first).toHaveAttribute('data-dot', 'gray'); // нет ответа — серая, не красная: устройство просто не в сети
});

test('устройства: компьютер на широком экране', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await seed(page);
  await page.setViewportSize({ width: 1536, height: 790 });
  await melete.open();
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('.pdnav [data-pp="link"]'); await page.waitForTimeout(500);
  await expect(page.locator('.pdpage .dvcard')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/devices-desk.png' });
  void errors;
});

// Новое устройство: принимающая сторона выбирает права (окно), потом ждёт ответа; одно устройство — одна карточка (29.11.2026)
test('устройства: новое устройство ждёт решения — окно «какие права дать», предложение, одна карточка', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ peers: { kk: { name: 'SM-A145F', at: Date.now(), role: 'pending', flow: 2, did: 'd1' } } }));
  });
  await melete.open();
  await page.waitForTimeout(2500); // сторож открывает окно
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh).toContainText('SM-A145F');
  await expect(sh.locator('[data-rp="pick"]')).toHaveCount(5); // по умолчанию ничего не выбрано (пять ролей с 30.11.2026)
  await expect(sh.locator('[data-rp="decline"]')).toBeVisible();
  await page.screenshot({ path: 'test-results/devices-chooser.png' });
  await sh.locator('[data-rp="pick"][data-v="control"]').click(); await page.waitForTimeout(400);
  await expect(sh).toContainText('Пульт');
  // предложено, не выдано: роль на этой стороне остаётся «ждёт решения», пока там не примут
  const peer = await page.evaluate(() => JSON.parse(localStorage.getItem('melete.sync')).peers.kk);
  expect(peer).toMatchObject({ role: 'pending', offer: 'control' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await openPage(page, melete);
  const cards = page.locator('.panel .dvcard');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('SM-A145F');
  await expect(page.locator('.panel .dvban[data-k="offered"]')).toContainText('Пульт'); // плашка вверху: предложено, ждём ответа
  await expect(cards.first().locator('.dvpill')).toHaveText('Ждёт решения');
  void errors;
});

test('устройства: «Отклонить» забывает новое устройство', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ peers: { kk: { name: 'SM-A145F', at: Date.now(), role: 'pending', flow: 2 } } }));
  });
  await melete.open();
  await page.waitForTimeout(2500);
  await page.locator('#sheetLayer [data-rp="decline"]').click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('melete.sync')).peers || {}).length)).toBe(0);
  void errors;
});

// Подключившийся: предложение роли — «Принять» / «Отказаться»; до принятия роль остаётся pending
test('устройства: предложение роли на подключившемся — окно с «Принять»', async ({ page, melete, errors }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { 'https://192.168.1.101:53329': { addr: 'https://192.168.1.101:53329', key: 'k2', name: 'SM-A145F', phone: true, last: 0, ids: [], fp: 'cd'.repeat(32), v: 3, myRole: 'pending', myOffer: 'own', since: Date.now() } } }));
  });
  await melete.open();
  await page.waitForTimeout(2500);
  const sh = page.locator('#sheetLayer .sheet');
  await expect(sh).toContainText('SM-A145F');
  await expect(sh).toContainText('Моё устройство');
  await expect(sh.locator('[data-rp="accept"]')).toBeVisible();
  await expect(sh.locator('[data-rp="refuse"]')).toBeVisible();
  await page.screenshot({ path: 'test-results/devices-offer.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await openPage(page, melete);
  const card = page.locator('.panel .dvcard').first();
  const ban = page.locator('.panel .dvban[data-k="answer"]');
  await expect(ban).toContainText('Моё устройство'); // предложена, не принята: плашка вверху с «Принять» / «Отказаться»
  await expect(ban.locator('[data-dv="accept"]')).toHaveCount(1);
  await expect(ban.locator('[data-dv="refuse"]')).toHaveCount(1);
  await expect(card.locator('.dvpill')).toHaveText('Ждёт решения');
  void errors;
});

// «Адрес устарел»: пять неудач подряд и больше суток; и запись прежнего компьютера, которая раньше пряталась
test('устройства: «адрес устарел» и прежний компьютер — карточки с «Найти заново» / «Забыть»', async ({ page, melete, errors }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({
      pc: { addr: 'https://192.168.1.114:53329', key: 'k1', name: 'PC', v: 3, fp: 'ab'.repeat(32), last: Date.now() - 3 * 86400000, fails: 6 },
    }));
  });
  await melete.open();
  await openPage(page, melete);
  const card = page.locator('.panel .dvcard').first();
  await expect(card).toContainText('Адрес устарел');
  await expect(card.locator('[data-dv="sync"]')).toHaveCount(2); // «Найти заново» в подсказке и «Синхронизировать»
  await expect(card.locator('[data-dv="forgetq"]')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/devices-stale.png' });
  await card.locator('[data-dv="forgetq"]').click(); await page.waitForTimeout(400);
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.panel .dvcard')).toHaveCount(0);
  void errors;
});

test('устройства: прежний компьютер без защиты — карточка вместо пустого списка', async ({ page, melete, errors }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ old: { addr: 'https://192.168.1.114:53329', name: 'PC' } }));
  });
  await melete.open();
  await openPage(page, melete);
  const card = page.locator('.panel .dvcard').first();
  await expect(card).toContainText('Адрес устарел');
  await expect(card.locator('[data-dv="oldadd"]')).toHaveCount(1);
  await card.locator('[data-dv="forgetq"]').click(); await page.waitForTimeout(400);
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.sync')).old)).toBeUndefined();
  void errors;
});

/* ---------- карточки: состояния и доставка предложения опросом (29.11.2026, сборка 385) ---------- */

// Сеть между устройствами подменяется на уровне Tauri (net_http): по адресу — «в сети», «нет ответа», «ошибка отпечатка»;
// /me отдаёт предложение, когда тест его «выложил» (window.__proposal), /roleans принимает ответ
const fakeNet = (page) => page.addInitScript(() => {
  window.__calls = [];
  const wrap = () => {
    const I = window.__TAURI_INTERNALS__;
    if (!I || I.__wrapped) return;
    const inv = I.invoke; I.__wrapped = true;
    I.invoke = async (cmd, args) => {
      if (cmd !== 'net_http') return inv(cmd, args);
      const u = new URL(args.url), ip = u.hostname, p = u.pathname.replace('/melete/v1', '');
      window.__calls.push(ip + p);
      const ok = (o) => ({ status: 200, data: JSON.stringify(o) });
      if (ip === '192.168.1.50') throw new Error('pin');
      if (ip === '192.168.1.101') {
        if (p === '/hello') return ok({ app: 'melete', name: 'SM-A145F', kind: 'phone' });
        if (p === '/me') return ok(window.__proposal ? { role: window.__role || 'pending', offer: window.__proposal, proposal: { role: window.__proposal, at: Date.now() } } : { role: window.__role || 'pending' });
        if (p === '/roleans') { window.__role = window.__proposal; window.__proposal = null; return ok({ ok: true, role: window.__role }); }
      }
      throw new Error('unreachable');
    };
  };
  wrap(); const t = setInterval(wrap, 20); setTimeout(() => clearInterval(t), 4000);
});

const seedCards = (page) => page.addInitScript(() => {
  if (localStorage.getItem('melete.sync')) return;
  const n = Date.now(), A = (ip, o) => ({ addr: 'https://' + ip + ':53329', key: 'k' + ip, v: 3, phone: true, ids: [], fp: (ip.split('.')[3].padStart(2, '0') + 'cd').repeat(16).slice(0, 64), ...o });
  localStorage.setItem('melete.sync', JSON.stringify({
    pc: { addr: 'https://192.168.1.114:53329', key: 'kpc', name: 'Студия ПК', v: 3, fp: 'ab'.repeat(32), last: n - 3 * 86400000, fails: 6 },
    devs: {
      'https://192.168.1.101:53329': A('192.168.1.101', { name: 'SM-A145F', myRole: 'own', last: n - 3 * 60000, syn: { at: n - 3 * 60000, songs: 116, sessions: 197 } }),
      'https://192.168.1.72:53329': A('192.168.1.72', { name: 'Honor MTN-NX1', myRole: 'view', last: n - 5 * 60000, syn: { at: n - 5 * 60000, songs: 116, sessions: 197 } }),
      'https://192.168.1.60:53329': A('192.168.1.60', { name: 'Galaxy Tab S9', myRole: 'pending', since: n - 60000 }),
      'https://192.168.1.50:53329': A('192.168.1.50', { name: 'Pixel 8', myRole: 'control', last: n - 86400000, mode: { rc: true, sync: false } }),
    },
    peers: { kk: { name: 'Redmi Note 12', at: n - 600000, role: 'own', flow: 2, did: 'd1' }, k2: { name: 'POCO F5', at: n - 30000, role: 'pending', flow: 2, did: 'd2' } },
  }));
});

test('устройства: карточки — значок, имя, одна строка состояния, роль, синхронизация (телефон и компьютер, скриншоты)', async ({ page, melete, errors }) => {
  await fakeTauri(page); await fakeNet(page); await seedCards(page);
  await page.addInitScript(() => { window.__role = 'own'; }); // SM-A145F уже выдал роль
  await melete.open();
  await page.waitForTimeout(2500); await page.keyboard.press('Escape'); await page.waitForTimeout(400); // сторож открыл окно выбора прав — закрыть
  await openPage(page, melete);
  await page.waitForTimeout(3500); // быстрая проверка /hello (таймаут 2 с)
  const card = (name) => page.locator('.panel .dvcard', { hasText: name });
  await expect(card('SM-A145F')).toHaveAttribute('data-dot', 'green');
  await expect(card('SM-A145F')).toContainText('В сети · Wi-Fi');
  await expect(card('SM-A145F')).not.toContainText('192.168.1.101'); // адрес не на экране (23.12.2026)
  await expect(card('SM-A145F')).toContainText(/Синхронизировано [23] мин назад \(песен 116, занятий 197\)/);
  await expect(card('SM-A145F').locator('.dvpill')).toHaveText('Моё устройство');
  await expect(card('Honor MTN-NX1')).toHaveAttribute('data-dot', 'gray');
  await expect(card('Honor MTN-NX1')).toContainText('Не в сети · был 5 мин назад');
  await expect(card('Galaxy Tab S9')).toHaveAttribute('data-dot', 'yellow');
  await expect(card('Galaxy Tab S9')).toContainText('Ждёт решения');
  await expect(card('Galaxy Tab S9').locator('[data-kind="tablet"]')).toHaveCount(1); // значок планшета
  await expect(card('Pixel 8')).toHaveAttribute('data-dot', 'red');
  await expect(card('Pixel 8')).toContainText('Ошибка связи');
  await expect(card('Студия ПК')).toHaveAttribute('data-dot', 'red');
  await expect(card('Студия ПК')).toContainText('Адрес устарел');
  await expect(card('Студия ПК').locator('[data-kind="pc"]')).toHaveCount(1);
  // плашки вверху: ждём выбора прав на другом устройстве; новое входящее ждёт решения здесь
  await expect(page.locator('.panel .dvban[data-k="waiting"]')).toContainText('Ждём, пока «Galaxy Tab S9» выберет права');
  await expect(page.locator('.panel .dvban[data-k="decide"]')).toContainText('Новое устройство «POCO F5» ждёт решения');
  await expect(page.locator('.panel .dvban[data-k="decide"] [data-dv="decide"]')).toBeVisible();
  // входящее без ответного канала: одна карточка, подсказка
  await expect(card('Redmi Note 12')).toContainText('Входящее, ответного канала нет');
  // блок «Это устройство»
  await expect(page.locator('.panel .dvself')).toContainText('Принимать подключения');
  for (const sel of ['.dvhead', '.dvbtn']) { const b = await card('SM-A145F').locator(sel).first().boundingBox(); expect(b.height).toBeGreaterThanOrEqual(40); }
  await page.screenshot({ path: 'test-results/devcards-phone-1.png' });
  await page.locator('.panel .dvself').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/devcards-phone-2.png' });
  await page.setViewportSize({ width: 1536, height: 790 }); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }));
  await page.screenshot({ path: 'test-results/devcards-desk.png' });
  void errors;
});

test('устройства: предложение роли доходит опросом без обратного канала; «Принять» на плашке', async ({ page, melete, errors }) => {
  await fakeTauri(page); await fakeNet(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('melete.sync')) return;
    localStorage.setItem('melete.sync', JSON.stringify({ devs: { 'https://192.168.1.101:53329': { addr: 'https://192.168.1.101:53329', key: 'k1', name: 'SM-A145F', phone: true, ids: [], fp: 'cd'.repeat(32), v: 3, myRole: 'pending', since: Date.now() } } }));
  });
  await melete.open();
  await openPage(page, melete);
  await expect(page.locator('.panel .dvban[data-k="waiting"]')).toContainText('Ждём, пока «SM-A145F» выберет права');
  // принимающий выбрал роль — предложение лежит у него; подключившийся сам опрашивает (раз в 5 с, пока открыт экран)
  await page.evaluate(() => { window.__proposal = 'own'; });
  await page.waitForSelector('.panel .dvban[data-k="answer"], #sheetLayer [data-rp="accept"]', { timeout: 15000 });
  expect(await page.evaluate(() => window.__calls.filter((c) => c.endsWith('/me')).length)).toBeGreaterThan(1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); // окно можно потерять — плашка остаётся
  const ban = page.locator('.panel .dvban[data-k="answer"]');
  await expect(ban).toContainText('Устройство «SM-A145F» предлагает: Моё устройство');
  await page.screenshot({ path: 'test-results/devcards-offer-banner.png' });
  await ban.locator('[data-dv="accept"]').click();
  await expect(page.locator('.panel .dvban[data-k="answer"]')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('.panel .dvcard').first().locator('.dvpill')).toHaveText('Моё устройство');
  void errors;
});
