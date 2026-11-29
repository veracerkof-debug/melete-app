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
  await expect(cards.nth(0)).toContainText('на связи');
  await expect(cards.nth(1)).toContainText('Pixel брата');
  await expect(cards.nth(1)).toContainText('ещё не обменивались');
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
  await expect(sh).toContainText('192.168.1.126');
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
test('устройства: не отвечает — подсказка и «Найти заново»; «Проверить связь» не падает без сети', async ({ page, melete }) => {
  await seed(page);
  await melete.open();
  await openPage(page, melete);
  // проверка связи в браузере не достучится до адреса — устройство помечается «не отвечает», и объясняется почему
  await page.locator('.panel .dvcard').first().locator('[data-dv="open"]').click(); await page.waitForTimeout(500);
  await page.locator('#sheetLayer [data-dvs="check"]').click();
  await page.waitForSelector('#sheetLayer .dvhint', { timeout: 15000 });
  await page.locator('#sheetLayer [data-close]').first().click(); await page.waitForTimeout(500);
  const first = page.locator('.panel .dvcard').first();
  await expect(first).toContainText('не отвечает');
  await expect(first.locator('.dvhint')).toContainText('Wi-Fi');
  await expect(first.locator('.dvhint [data-dv="sync"]')).toHaveCount(1); // «Найти заново» — синхронизация сама ищет компьютер в сети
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
  await expect(sh.locator('[data-rp="pick"]')).toHaveCount(4); // по умолчанию ничего не выбрано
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
  await expect(cards.first().locator('.dvhint')).toContainText('Пульт');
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
  await expect(card.locator('.dvhint')).toContainText('Моё устройство'); // предложена, не принята
  await expect(card.locator('[data-dv="answer"]')).toHaveCount(1);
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
  await expect(card).toContainText('адрес устарел');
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
  await expect(card).toContainText('адрес устарел');
  await expect(card.locator('[data-dv="oldadd"]')).toHaveCount(1);
  await card.locator('[data-dv="forgetq"]').click(); await page.waitForTimeout(400);
  await page.locator('.ask [data-k="yes"]').click(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('melete.sync')).old)).toBeUndefined();
  void errors;
});
