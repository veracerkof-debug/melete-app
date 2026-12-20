// Полная настройка вкладок жестом (решение автора 28.10.2026): удержание — режим правки, вкладка вверх — в «Инструменты»,
// карточка на полосу — вкладкой, «+» и «−» для тех, кто жест не знает; главная остаётся. «Минимал» — две страницы и
// все значки на главной
import { test, expect } from './melete.js';

const tabs = (page) => page.evaluate(() => [...document.querySelectorAll('.tabbar .tab')].map((x) => x.dataset.tab).join(','));

test.skip('правка вкладок: песни в инструменты и обратно, инструмент вкладкой (12.12.2026: панель фиксирована — пять экранов)', async ({ page, melete, errors }) => {
  await melete.open();
  expect(await tabs(page)).toContain('library');
  // удержание «Песен» — режим правки, ведение вверх — в «Инструменты»
  let c = await page.locator('.tab[data-tab="library"]').boundingBox();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await page.mouse.down(); await page.waitForTimeout(700);
  await expect(page.locator('html')).toHaveClass(/arrange/);
  await page.mouse.move(c.x + c.width / 2, c.y - 150, { steps: 8 }); await page.mouse.move(c.x + c.width / 2, c.y - 300, { steps: 8 });
  await page.mouse.up(); await page.waitForTimeout(500);
  expect(await tabs(page)).not.toContain('library');
  await expect(page.locator('.arrghost')).toHaveCount(0); // призрак (в обёртках классов) убран целиком
  // главную не унести
  await expect(page.locator('.tab[data-tab="home"] .arrb')).toHaveCount(0);
  // в «Инструментах» — карточка «Песен»; ведение на полосу перед «Инструментами» — снова вкладка
  await page.click('.tab[data-tab="tools"]'); await page.waitForTimeout(800);
  c = await page.locator('.tgrid [data-open-tool="library"]').boundingBox();
  const lib = await page.locator('.tab[data-tab="tools"]').boundingBox();
  await page.mouse.move(c.x + 30, c.y + 30); await page.mouse.down(); await page.mouse.move(c.x + 50, c.y + 50, { steps: 4 });
  await page.mouse.move(lib.x + 5, lib.y + lib.height / 2, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(500);
  expect(await tabs(page)).toBe('home,library,tools');
  // «+» у пианино — вкладкой; «−» — обратно
  await page.locator('.tgrid [data-open-tool="piano"] .arrb.in').click({ force: true }); await page.waitForTimeout(400);
  expect(await tabs(page)).toContain('piano');
  await page.locator('.tab[data-tab="piano"] .arrb').click({ force: true }); await page.waitForTimeout(400);
  expect(await tabs(page)).not.toContain('piano');
  // «−» на карточке — выключить инструмент, как в «Модулях и функциях» (06.11.2026); «Вернуть» в сообщении
  await page.locator('.tgrid [data-open-tool="tuner"] .arrb.off').click({ force: true }); await page.waitForTimeout(400);
  await expect(page.locator('.tgrid [data-open-tool="tuner"]')).toHaveCount(0);
  await page.locator('.toast button').click(); await page.waitForTimeout(400);
  await expect(page.locator('.tgrid [data-open-tool="tuner"]')).toHaveCount(1);
  await page.click('[data-arr="done"]'); await page.waitForTimeout(300);
  await expect(page.locator('html')).not.toHaveClass(/arrange/);
  // без правки карточка страницы открывает её
  await page.locator('.tab[data-tab="library"]').click(); await page.waitForTimeout(300);
  await expect(page.locator('.tab[data-tab="library"]')).toHaveAttribute('aria-current', 'page');
});

// «Минимал» убран у пользователей (30.11.2026, docs/minimal-mode.md): проверка пропущена до решения автора
test.skip('«Минимал»: три вкладки (с 06.11.2026 и «Инструменты»), значки и на главной', async ({ page, melete, errors }) => {
  await melete.open({ mono: true });
  expect(await tabs(page)).toBe('home,library,tools');
  const grid = page.locator('.mono-home .mall');
  await expect(grid.locator('[data-open-tool="calendar"]')).toHaveCount(1);
  await expect(grid.locator('[data-open-tool="metro"]')).toHaveCount(1);
  await expect(grid.locator('.mlbl')).toHaveCount(0); // без подписей
  await grid.locator('[data-open-tool="calendar"]').click(); await page.waitForTimeout(500);
  await expect(page.locator('#main')).toContainText(/\d/); // открылась страница календаря
  expect(await page.evaluate(() => !document.querySelector('.mono-home'))).toBe(true);
});

test('«Инструменты»: компактно, на карточке — последнее состояние после перезапуска', async ({ page, melete, errors }) => {
  await melete.open({ settings: { quick: ['audio', 'notes'], metro: { bpm: 233, num: 4, den: 4, sub: 1 } } });
  await page.click('.tab[data-tab="tools"]'); await page.waitForTimeout(1500);
  await expect(page.locator('.tgrid [data-open-tool="metro"] .tcs2')).toContainText('233');
  // все карточки — на одном экране телефона
  const last = await page.locator('.tgrid [data-open-tool]').last().boundingBox();
  expect(last.y + last.height).toBeLessThan(page.viewportSize().height);
});


test('занятие: любой инструмент во весь экран — двойное касание по полоске окна', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.free('HH', ['drone', 'metro']);
  const grip = page.locator('.ws .grip').first();
  await grip.click(); await page.waitForTimeout(80); await grip.click(); await page.waitForTimeout(700);
  await expect(page.locator('.ws .pane.pfull')).toHaveCount(1);
  await expect(page.locator('#sheetLayer .scrim')).toHaveCount(0); // меню окна не открылось
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await expect(page.locator('.ws .pane.pfull')).toHaveCount(0);
  // одно касание — меню окна, в нём «Полный экран» и у метронома
  await page.locator('.ws .grip').nth(1).click(); await page.waitForTimeout(700);
  await expect(page.locator('.sheet [data-pm="pure"]')).toHaveCount(1);
});

test('занятие: кнопка полного экрана — у пианино и глайдера (у остальных жест); войти и свернуть', async ({ page, melete, errors }) => {
  await melete.open();
  await melete.free('HH', ['piano', 'glider']); // окна внутри колонок — тоже на весь экран
  const btn = page.locator('.ws .pane .pfbtn').first();
  await expect(btn).toBeVisible();
  await btn.click(); await page.waitForTimeout(600);
  await expect(page.locator('.ws .pane.pfull')).toHaveCount(1);
  const vp = page.viewportSize(), box = await page.locator('.ws .pane.pfull').boundingBox();
  expect(box.width).toBe(vp.width); expect(box.height).toBe(vp.height);
  const b = await page.locator('.ws .pane.pfull > .pfbtn').boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(40); // в полном экране — крупная «Свернуть»
  // закрытая шторка микшера не торчит у правого края (слово автора 13.11.2026)
  const mx = await page.evaluate(() => { const m = document.querySelector('#mixd'); if (!m) return null; const r = m.getBoundingClientRect(); return { left: r.left, vis: getComputedStyle(m).visibility }; });
  if (mx) expect(mx.left >= vp.width || mx.vis === 'hidden').toBe(true);
  await page.locator('.ws .pane.pfull > .pfbtn').click(); await page.waitForTimeout(600);
  await expect(page.locator('.ws .pane.pfull')).toHaveCount(0);
  await expect(btn).toBeVisible();
});

// Блоки главной разной высоты (слово автора 06.11.2026, «переносятся некорректно»): поднятый блок остаётся под пальцем,
// не меняется с соседом туда-сюда, отпущенный — встаёт на новое место
test('блоки главной: перенос — блок под пальцем, порядок меняется', async ({ page, melete, errors }) => {
  await melete.open();
  // переставлять блоки можно в правке; карандаша в шапке больше нет — «⋯» → «Правка экрана» (14.12.2026, как в homeedit) — 20.12.2026
  await melete.click('[data-act="homemore"]'); await page.locator('.hmenu button', { hasText: 'Правка экрана' }).click(); await page.waitForTimeout(400);
  const ids = () => page.evaluate(() => [...document.querySelectorAll('[data-hb]')].map((x) => x.dataset.hb));
  const before = await ids();
  expect(before.length).toBeGreaterThan(2);
  const last = before[before.length - 1];
  const el = page.locator('[data-hb="' + last + '"]');
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  const fx = b.x + 20, fy = b.y + 12;
  await page.mouse.move(fx, fy); await page.mouse.down(); await page.waitForTimeout(650);
  // ведём вверх медленно; на каждом шаге точка блока под пальцем — та же (±12 px)
  let y = fy;
  const dev = [];
  for (let i = 0; i < 30; i++) {
    y -= 12;
    if (y < 120) break;
    await page.mouse.move(fx, y, { steps: 2 });
    const r = await el.boundingBox();
    // точка блока под пальцем: из-за «приподнятого» масштаба 1,04 (от середины) — поправка
    const px = r.x + r.width / 2 + (20 - b.width / 2) * 1.04, py = r.y + r.height / 2 + (12 - b.height / 2) * 1.04;
    dev.push(Math.round(Math.hypot(px - fx, py - y)));
  }
  expect(Math.max(...dev), dev.join(',')).toBeLessThan(10);
  {
  }
  await page.mouse.up(); await page.waitForTimeout(500);
  const after = await ids();
  expect(after.indexOf(last)).toBeLessThan(before.indexOf(last));
});
