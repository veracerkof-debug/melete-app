// Компьютер (окно 1536×790, мышь): навигация сверху, настройки в две колонки, песни сеткой, игра на пианино с клавиатуры
import { test, expect } from './melete.js';

test.use({ viewport: { width: 1536, height: 790 }, hasTouch: false });

// Окно Windows: Tauri подменён — команды отвечают как на компьютере без сети
const fakeTauri = (page) => page.addInitScript(() => {
  let cb = 0;
  const st = { on: false, port: 53319, ips: ['192.168.1.23'], name: 'PC' };
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb,
    unregisterCallback: () => {},
    convertFileSrc: (p) => p,
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    invoke: async (cmd) => {
      if (cmd === 'sync_start') { st.on = true; return st; }
      if (cmd === 'sync_status') return st;
      if (cmd === 'sync_stop') { st.on = false; return null; }
      if (cmd === 'guest_status') return { on: false, ips: st.ips, name: 'PC', port: 53320 };
      if (cmd === 'localsend_status') return { on: false, ips: st.ips, alias: 'Melete · PC' };
      if (cmd === 'startup_files') return [];
      // браузер проверок на Linux (CI — ubuntu): без «да» на update_ok программа считает себя пакетом .deb и обновления не ищет (20.12.2026)
      if (cmd === 'update_ok') return true;
      return null;
    },
  };
});

test('настольная раскладка', async ({ page, melete, errors }) => {
  await melete.open();
  expect(await page.evaluate(() => document.documentElement.classList.contains('desk'))).toBe(true);
  const rail = await page.evaluate(() => { const r = document.querySelector('.dtop').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.height)]; });
  expect(rail[0]).toBe(0); // навигация — полоса сверху на всю ширину (27.11.2026; у не-новичка — .dtop, deskshell.js), рельса инструментов — отдельно слева
  expect(rail[1]).toBeGreaterThan(1400);
  expect(rail[2]).toBeLessThan(90);
  expect(await melete.overflow()).toEqual([]);
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  expect(await melete.count('.pdesk .pdnav')).toBe(1);
  await melete.click('.pdnav [data-pp="look"]'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelector('.pdpage')?.dataset.shown)).toBe('look');
  expect(errors).toEqual([]);
});

test('пианино с клавиатуры компьютера', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.free('F', ['piano']);
  expect(await melete.count('.kb .kq')).toBeGreaterThan(10);
  await page.mouse.click(5, 5); // фокус — в окне, не в поле ввода
  await page.keyboard.down('KeyZ'); await page.waitForTimeout(150);
  expect(await page.evaluate(() => !!document.querySelector('.kb [data-m="60"].down'))).toBe(true);
  await page.keyboard.up('KeyZ'); await page.waitForTimeout(150);
  expect(await page.evaluate(() => !!document.querySelector('.kb [data-m="60"].down'))).toBe(false);
  // ↑ — октава выше: Z играет C5
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300);
  await page.keyboard.down('KeyZ'); await page.waitForTimeout(150);
  expect(await page.evaluate(() => !!document.querySelector('.kb [data-m="72"].down'))).toBe(true);
  await page.keyboard.up('KeyZ');
  await page.keyboard.press('ArrowDown');
  expect(errors).toEqual([]);
});

// Окно Windows (Tauri подменён): «Телефон и компьютер» — один раздел; «Принимать телефон» показывает адрес и код
test('телефон и компьютер — одно место в настройках', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  await melete.open();
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('.pdnav [data-pp="link"]'); await page.waitForTimeout(400);
  const pg = page.locator('.pdpage');
  await expect(pg.locator('[data-psw="syncSrv"]')).toHaveCount(1);
  await expect(pg.locator('[data-act="ens"]')).toHaveCount(1);
  await pg.locator('[data-dv="grp"][data-g="guest"]').click(); await page.waitForTimeout(300); // «Другие способы» → раздача гостям
  await expect(pg.locator('[data-psw="guestOn"]')).toHaveCount(1);
  await pg.locator('[data-psw="syncSrv"]').check({ force: true }); await page.waitForTimeout(400);
  await pg.locator('[data-dv="code"]').click(); await page.waitForTimeout(500); // «Показать код» — шаг мастера с адресом и кодом
  // роль выбирается после подключения (не до): сразу адрес и код
  await expect(page.locator('#sheetLayer .sypair')).not.toContainText('192.168.1.23'); // адрес только по кнопке (23.12.2026)
  await page.screenshot({ path: 'test-results/link-page.png' });
  // «Данные и копии» — без связи
  await melete.click('.pdnav [data-pp="data"]'); await page.waitForTimeout(400);
  await expect(page.locator('.pdpage [data-psw="syncSrv"]')).toHaveCount(0);
  void errors;
});

// Обновления: строка в профиле, шторка — режим «автоматически / по кнопке», проверка на GitHub (ответ подменён)
test('обновления: режим и проверка', async ({ page, melete, errors }) => {
  await fakeTauri(page);
  const rel = JSON.stringify({ assets: [{ name: 'Melete-Dev-Setup.exe', state: 'uploaded', size: 1, browser_download_url: 'https://github.com/veracerkof-debug/melete-app/releases/download/dev/Melete-Dev-Setup.exe' }, { name: 'windows-7.ver', state: 'uploaded' }] });
  // с 20.12.2026 проверка сначала читает файл версий на сайте (rel/<канал>.json), API — запасной путь: подменяются оба
  await page.route('https://veracerkof-debug.github.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: rel }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: rel }));
  await melete.open();
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('[data-act="upd"]'); await page.waitForTimeout(500);
  const sh = page.locator('.sheet');
  await expect(sh.locator('[data-seg="updMode"] [data-v="auto"]')).toHaveAttribute('aria-pressed', 'true');
  await sh.locator('[data-seg="updMode"] [data-v="button"]').click();
  await expect(sh.locator('[data-seg="updMode"] [data-v="button"]')).toHaveAttribute('aria-pressed', 'true');
  await sh.locator('[data-u="check"]').click(); await page.waitForTimeout(800);
  // собрано у себя (сборка 0) — не обновляется: «установлена последняя» (статус — карточкой .updst с 22.11.2026)
  await expect(sh.locator('.updst')).toContainText(/последняя/);
  await page.screenshot({ path: 'test-results/update-sheet.png' });
  void errors;
});
