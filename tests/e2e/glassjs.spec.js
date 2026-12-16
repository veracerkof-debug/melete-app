// «Жидкое стекло», JS-часть (liquidglass.js, glasstouch.js, glasscontrols.js): включается атрибутом, живёт без лишней работы
// и целиком убирается при выключении (docs/tech/performance.md)
import { test, expect } from './melete.js';

test('стекло: нет линзы под вкладкой, свет от касания; выключение убирает всё', async ({ page, melete, errors }) => {
  await melete.open({ settings: { glass: true } });
  await expect(page.locator('html[data-glass]')).toHaveCount(1);
  // внутри панели вкладок нет второй капсулы (линзы) и «пузыря»: выбранная вкладка — цвет и чёрточка (слово автора 02.12.2026)
  await page.waitForSelector('.tabbar .tab[aria-current="page"]', { timeout: 5000 });
  await melete.tab('tools');
  await page.waitForTimeout(500);
  expect(await melete.count('.gl-lens')).toBe(0);
  const tabLook = await page.evaluate(() => { const t = document.querySelector('.tabbar .tab[aria-current="page"]'); return { bubble: getComputedStyle(t, '::before').display, dash: getComputedStyle(t, '::after').content, bg: getComputedStyle(t).backgroundColor }; });
  expect(tabLook.bubble).toBe('none'); expect(tabLook.dash).not.toBe('none'); expect(tabLook.bg).toBe('rgba(0, 0, 0, 0)');
  // свет от пальца: вставляется при нажатии и убирается после
  const c = await melete.centre('.tabbar .tab[aria-current="page"]');
  await page.mouse.move(c[0], c[1]); await page.mouse.down();
  await page.waitForTimeout(150);
  expect(await melete.count('.tabbar > .gl-glow')).toBe(1); // нажатие на панель вкладок — свет внутри неё
  await page.mouse.up(); await page.waitForTimeout(700);
  expect(await melete.count('.gl-glow')).toBe(0);
  // выключили — ни света, ни фильтров, ни пилюль
  await page.evaluate(() => { document.documentElement.removeAttribute('data-glass'); document.documentElement.removeAttribute('data-lg'); }); // как applyGlass (core/settings.js)
  await page.waitForTimeout(500);
  expect(await melete.count('.gl-lens, .gl-glow, .glpill, svg[data-lg-defs], [data-lg-on]')).toBe(0);
  await page.evaluate(() => document.documentElement.setAttribute('data-glass', ''));
  await page.waitForTimeout(300);
  expect(await melete.count('.gl-lens')).toBe(0);
  expect(errors).toEqual([]);
});

test('стекло выключено: движок ничего не вставляет в страницу', async ({ page, melete, errors }) => {
  await melete.open({ settings: { glass: false } });
  await melete.tab('tools');
  await page.waitForTimeout(600);
  expect(await melete.count('html[data-glass], html[data-lg], .gl-lens, .gl-glow, .glpill, svg[data-lg-defs]')).toBe(0);
  expect(errors).toEqual([]);
});
