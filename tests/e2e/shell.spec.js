// Оболочка: вкладки, панель и все её страницы, отчёт о проблеме — открываются без ошибок
import { test, expect } from './melete.js';

test('вкладки и панель', async ({ page, melete, errors }) => {
  await melete.open({ settings: { church: true, feat: { studio: true } } });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((x) => x.dataset.tab));
  expect(tabs.length).toBeGreaterThan(3);
  for (const id of tabs) { await melete.tab(id); expect(await melete.count('.tabbar [data-tab="' + id + '"]'), id).toBe(1); }
  await melete.tab('home');
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  expect(await melete.count('#panelLayer')).toBe(1);
  const pages = await page.evaluate(() => [...document.querySelectorAll('#panelLayer [data-pp]')].map((x) => x.dataset.pp).filter((x) => x !== 'root'));
  expect(pages.length).toBeGreaterThan(5);
  for (const pg of pages) {
    await melete.click('#panelLayer [data-pp="' + pg + '"]'); await page.waitForTimeout(450);
    expect(await melete.count('#panelLayer > .wrap'), pg).toBe(1);
    await melete.click('[data-pp="root"]'); await page.waitForTimeout(250);
  }
  // отчёт о проблеме: сначала диагностика, из неё — отчёт; текст собирается
  await melete.click('[data-act="diag"]'); await page.waitForTimeout(600);
  await melete.click('[data-dg-act="report"]'); await page.waitForTimeout(500);
  await melete.click('[data-rpt="show"]'); await page.waitForTimeout(800);
  expect(await melete.text('.rptpre')).toContain('Melete');
  expect(errors).toEqual([]);
});

test('первый запуск: стартовый экран, не главная', async ({ page, melete, errors }) => {
  await melete.open({ fresh: true });
  await page.waitForTimeout(800);
  expect(await melete.count('.tabbar .tab')).toBe(0);
  expect((await page.evaluate(() => document.body.innerText)).length).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test.skip('вкладки: инструмент вниз и обратно; Студия — снова отдельный инструмент (06.11.2026; 12.12.2026: панель фиксирована — пять экранов)', async ({ page, melete, errors }) => {
  await melete.open();
  const bar = () => page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((x) => x.dataset.tab));
  await melete.click('[data-act="panel"]'); await page.waitForTimeout(500);
  await melete.click('[data-pp="tabs"]'); await page.waitForTimeout(450);
  await melete.click('[data-tabmk="metro"]'); await page.waitForTimeout(300);
  expect(await bar()).toContain('metro');
  expect(await melete.count('[data-tabun="metro"]')).toBe(1);
  await melete.click('[data-tabun="metro"]'); await page.waitForTimeout(300);
  expect(await bar()).not.toContain('metro');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('#panelLayer [data-close], #panelLayer .close')?.click());
  await page.waitForTimeout(300);
  await melete.tab('tools'); await page.waitForTimeout(400);
  expect(await melete.count('[data-open-tool="studio"]')).toBe(1);
  expect(errors).toEqual([]);
});

// Смахивание между нижними вкладками (автор 06.11.2026): влево — следующая, вправо — предыдущая; по тексту Библии — главы
test('смахивание: нижние вкладки', async ({ page, melete, errors }) => {
  await melete.open();
  const cur = () => page.evaluate(() => document.querySelector('.tabbar .tab[aria-current="page"]')?.dataset.tab);
  const order = await page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((x) => x.dataset.tab));
  expect(order).toEqual(['notebook', 'library', 'home', 'tools', 'train']); // пять экранов (12.12.2026)
  expect(await cur()).toBe('home'); // запуск — на главной, она посередине
  await melete.swipe('#main', -170, 0, { fy: 0.3 });
  expect(await cur()).toBe('tools');
  await melete.swipe('#main', 170, 0, { fy: 0.3 });
  expect(await cur()).toBe('home');
  await melete.swipe('#main', 170, 0, { fy: 0.3 });
  expect(await cur()).toBe('library');
  await melete.swipe('#main', 170, 0, { fy: 0.3 }); // левее — «Блокнот» (с 12.12.2026 вечером вместо «Настроек»)
  expect(await cur()).toBe('notebook');
  expect(errors).toEqual([]);
});

// «Песни» (отчёт автора 08.11): по списку — между вкладками; по полосе жанров у её края — тоже (как в телефонах)
test('смахивание: «Песни» — по списку и по полосе чипов у края', async ({ page, melete, errors }) => {
  await melete.open();
  const cur = () => page.evaluate(() => document.querySelector('.tabbar .tab[aria-current="page"]')?.dataset.tab);
  await melete.tab('library'); await page.waitForTimeout(300);
  const demo = page.locator('#main [data-act="demoAdd"]');
  if (await demo.count()) { await demo.first().click(); await page.waitForTimeout(1500); }
  const fy = await page.evaluate((sel) => { const m = document.querySelector('#main').getBoundingClientRect(), r = document.querySelector(sel).getBoundingClientRect(); return (r.y + r.height / 2 - m.y) / m.height; }, '#main .slist');
  await melete.swipe('#main', -170, 0, { fy: Math.min(0.9, fy) });
  expect(await cur()).not.toBe('library'); // вправо от «Песен» — главная
  await melete.tab('library'); await page.waitForTimeout(300);
  const fb = await page.evaluate(() => { const m = document.querySelector('#main').getBoundingClientRect(), r = (document.querySelector('#main .slist')).getBoundingClientRect(); return (r.y + r.height / 2 - m.y) / m.height; });
  await melete.swipe('#main', 170, 0, { fy: fb }); // без полосы чипов — вправо можно сразу; левее «Песен» — «Блокнот» (открываются)
  expect(await cur()).toBe('notebook');
  expect(errors).toEqual([]);
});

test('студия выключена по умолчанию (19.12.2026), лупер остаётся в «Инструментах»', async ({ page, melete }) => {
  test.setTimeout(60_000);
  await melete.open({ settings: { studioOffDone: false } });
  expect(((await melete.settings()).off || {}).studio).toBe(true);
  await melete.tab('tools');
  expect(await melete.count('.tgrid [data-open-tool="studio"]')).toBe(0);
  expect(await melete.count('.tgrid [data-open-tool="looper"]')).toBe(1);
});
