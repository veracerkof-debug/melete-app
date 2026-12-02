// «Инструменты» на одном экране без прокрутки; шапка с настройками — только на главном (слово автора 02.12.2026)
import { test, expect } from './melete.js';

const SIZES = [[360, 640], [390, 844], [412, 915], [844, 390]];

// Показать во вкладке не больше n плиток: остальные убраны (settings.toolsTab.off)
async function openWith(page, melete, n) {
  await melete.open();
  await melete.tab('tools');
  const ids = await page.$$eval('.tgrid [data-open-tool]', (els) => els.map((e) => e.dataset.openTool));
  await melete.open({ settings: { toolsTab: { order: [], off: ids.slice(n) } } });
  await melete.tab('tools');
  await page.waitForTimeout(400);
}
const metrics = (page) => page.evaluate(() => {
  const m = document.querySelector('#main'), g = document.querySelector('.tgrid'), tb = document.querySelector('.tabbar').getBoundingClientRect();
  const cards = [...g.querySelectorAll('.tcard2')].map((c) => c.getBoundingClientRect());
  return {
    scroll: [m.scrollHeight, m.clientHeight], doc: [document.documentElement.scrollHeight, innerHeight], n: cards.length,
    minH: Math.min(...cards.map((r) => r.height)), minW: Math.min(...cards.map((r) => r.width)),
    bottom: Math.max(...cards.map((r) => r.bottom)), tabTop: tb.top, left: Math.min(...cards.map((r) => r.left)), right: Math.max(...cards.map((r) => r.right)),
  };
});

for (const [w, h] of SIZES) {
  for (const n of [6, 12, 18]) {
    test('инструменты на одном экране: ' + w + '×' + h + ', плиток до ' + n, async ({ page, melete, errors }) => {
      await page.setViewportSize({ width: w, height: h });
      await openWith(page, melete, n);
      const r = await metrics(page);
      expect(r.n).toBeGreaterThanOrEqual(Math.min(n, 4));
      expect(r.scroll[0], 'прокрутка экрана инструментов').toBeLessThanOrEqual(r.scroll[1]);
      expect(r.doc[0], 'прокрутка страницы').toBeLessThanOrEqual(r.doc[1]);
      expect(r.minH, 'высота плитки').toBeGreaterThanOrEqual(40);
      expect(r.minW, 'ширина плитки').toBeGreaterThanOrEqual(40);
      expect(r.bottom, 'плитки не заходят под вкладки').toBeLessThanOrEqual(r.tabTop + 1);
      expect(r.tabTop - r.bottom, 'пустой хвост снизу').toBeLessThan(24);
      expect(r.left).toBeGreaterThanOrEqual(0); expect(r.right).toBeLessThanOrEqual(w);
    });
  }
}

// Много плиток (до ~24): клоны последней плитки — сетка пересчитывается и всё равно на одном экране
for (const [w, h] of [[360, 640], [390, 844], [844, 390]]) {
  for (const n of [18, 24]) {
    test('инструменты: ' + n + ' плиток на ' + w + '×' + h, async ({ page, melete, errors }) => {
      await page.setViewportSize({ width: w, height: h });
      await melete.open(); await melete.tab('tools');
      await page.evaluate(async (n) => {
        const g = document.querySelector('.tgrid');
        while (g.querySelectorAll('.tcard2').length < n) g.insertBefore(g.querySelector('.tcard2').cloneNode(true), g.querySelector('.tcard2'));
        (await import('/src/core/screens/tools.js')).fitToolsGrid(document.querySelector('#main'));
      }, n);
      await page.waitForTimeout(200);
      const r = await metrics(page);
      expect(r.n).toBe(n);
      expect(r.scroll[0]).toBeLessThanOrEqual(r.scroll[1]);
      expect(r.doc[0]).toBeLessThanOrEqual(r.doc[1]);
      expect(r.minH).toBeGreaterThanOrEqual(40);
      expect(r.tabTop - r.bottom).toBeLessThan(24);
    });
  }
}

test('инструменты: все плитки (по умолчанию) на одном экране, с «Жидким стеклом» и без', async ({ page, melete, errors }) => {
  for (const glass of [false, true]) {
    await melete.open({ settings: glass ? { glass: true } : {} });
    await melete.tab('tools'); await page.waitForTimeout(400);
    const r = await metrics(page);
    expect(r.scroll[0]).toBeLessThanOrEqual(r.scroll[1]);
    expect(r.minH).toBeGreaterThanOrEqual(40);
  }
});

test('инструменты: плитка открывается, «убранные» — плиткой в сетке', async ({ page, melete, errors }) => {
  await melete.open({ settings: { toolsTab: { order: [], off: ['glider'] } } });
  await melete.tab('tools');
  expect(await melete.count('[data-tools-hidden]')).toBe(1);
  await melete.click('[data-tools-hidden]'); await page.waitForTimeout(500);
  expect(await melete.count('[data-tback="glider"]')).toBe(1);
});

test('шапка с настройками — только на главном; «Песни» и «Инструменты» чисто рабочие', async ({ page, melete, errors }) => {
  await melete.open();
  expect(await melete.count('#main .topbar .avatar')).toBe(1);
  await melete.tab('library');
  expect(await melete.count('#main .avatar')).toBe(0);
  expect(await melete.count('#main [data-act="panel"]')).toBe(0);
  expect(await melete.count('#main [data-act="aichat"], #main [data-act="pomo"], #main [data-act="homeedit"]')).toBe(0);
  expect(await melete.count('#main [data-act="addSong"]')).toBeGreaterThan(0);
  expect(await melete.count('#main .tbtitle')).toBe(1);
  await melete.tab('tools');
  expect(await melete.count('#main .avatar, #main .topbar')).toBe(0);
  await melete.tab('home');
  expect(await melete.count('#main .topbar .avatar')).toBe(1);
  await melete.click('#main .topbar .avatar'); await page.waitForTimeout(500);
  expect(await melete.count('#panelLayer')).toBe(1);
});

test('Библия: без профиля и настроек в шапке', async ({ page, melete, errors }) => {
  await melete.open({ settings: { church: true } });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((x) => x.dataset.tab));
  if (tabs.includes('bible')) { await melete.tab('bible'); await page.waitForTimeout(800); } else { await page.evaluate(() => window.__melete?.app?.showTool?.('bible')); await page.waitForTimeout(800); }
  expect(await melete.count('.avatar')).toBe(0);
});
