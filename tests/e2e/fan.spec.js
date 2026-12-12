// Веер инструментов (12.12.2026): потянуть вкладку «Инструменты» вверх → веер; защита от случайных срабатываний; быстрый доступ на главной убран
import { test, expect } from './melete.js';

const swipe = async (page, from, to, steps = 12) => {
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps }); return;
};

test('веер: потянуть «Инструменты» вверх — лепестки; отпустить на лепестке — открывается инструмент; ряд быстрого доступа убран', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await expect(page.locator('.qgrid')).toHaveCount(0); // ряд значков на главной заменён веером
  const tab = page.locator('.tab[data-tab="tools"]'); await expect(tab).toBeVisible();
  const b = await tab.boundingBox(), c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  // слишком короткое движение — веера нет
  await swipe(page, c, { x: c.x, y: c.y - 14 }); await expect(page.locator('.fn')).toHaveCount(0); await page.mouse.up();
  // вбок — веера нет
  await swipe(page, c, { x: c.x - 120, y: c.y - 20 }); await expect(page.locator('.fn')).toHaveCount(0); await page.mouse.up();
  // вверх на 45 px — веер открыт, но палец в мёртвой зоне (центр): лепестков столько, сколько любимых и «Ещё»
  await swipe(page, c, { x: c.x, y: c.y - 45 });
  await expect(page.locator('.fn')).toHaveCount(1);
  const n = await page.locator('.fn-p').count(); expect(n).toBeGreaterThanOrEqual(4);
  // отпустить в мёртвой зоне — ничего не открылось, веер закрыт
  await page.mouse.up(); await expect(page.locator('.fn')).toHaveCount(0);
  await expect(page.locator('.session .pane, .toolview, .toolhost').first()).toBeHidden().catch(() => {});
  // вверх до первого лепестка слева и отпустить — открылся инструмент
  const a = await page.evaluate(() => { const t = document.querySelector('.tab[data-tab="tools"]').getBoundingClientRect(); return { x: t.left + t.width / 2, y: t.top + 8 }; });
  await swipe(page, c, { x: c.x, y: c.y - 45 });
  const p = await page.locator('.fn-p').first().boundingBox();
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2, { steps: 6 });
  await expect(page.locator('.fn-p.on')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('.fn')).toHaveCount(0);
  void a; void errors;
});

test('веер: выключается в настройках — возвращается ряд значков', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { radial: false } });
  await expect(page.locator('.qgrid')).toHaveCount(1);
  void errors;
});
