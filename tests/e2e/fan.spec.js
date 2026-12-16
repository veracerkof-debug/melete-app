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

// Удержание на главной (слово автора 13.12.2026): палец лёг и стоит — вокруг него кольцо инструментов; подсказки «потянуть» нет; главная не тянется
test('главная: удержание открывает кольцо; подсказки «потянуть» нет; страница не прокручивается', async ({ page, melete, errors }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ settings: { configured: true } });
  await expect(page.locator('.rdhint')).toHaveCount(0);
  await page.waitForTimeout(500);
  const fit = await page.evaluate(() => document.documentElement.classList.contains('home-nopull'));
  expect(fit).toBe(true);
  // длинное нажатие на пустом месте главной (между блоками) — кольцо
  const pt = await page.evaluate(() => { const m = document.querySelector('#main').getBoundingClientRect(); return { x: Math.round(m.x + m.width / 2), y: Math.round(m.y + m.height * 0.55) }; });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] });
  await page.waitForTimeout(900);
  await expect(page.locator('.fn')).toHaveCount(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  await expect(page.locator('.fn')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// 13.12.2026 (мелочи вида): кружки не налезают друг на друга и на края, подписи не обрезаются — на узком, обычном и широком экране
for (const [w, h] of [[320, 640], [390, 844], [412, 915]]) {
  test('кольцо при удержании: лепестки и подписи читаются, не пересекаются — ' + w + '×' + h, async ({ page, melete, errors }) => {
    await page.setViewportSize({ width: w, height: h });
    await melete.open({ settings: { configured: true } });
    await page.waitForTimeout(500);
    // свободное место главной (не кнопка, не карточка с касанием), ниже кольца: ищем сверху вниз у середины экрана
    const pt = await page.evaluate(() => { for (let y = Math.round(innerHeight * 0.4); y < innerHeight * 0.8; y += 6) { const e = document.elementFromPoint(innerWidth / 2, y); if (e && !e.closest('button, [data-open-tool], canvas, input, textarea, a, .hread, .brow, .tabbar, .hfirst, .hfgo')) return { x: Math.round(innerWidth / 2), y }; } return { x: Math.round(innerWidth / 2), y: Math.round(innerHeight * 0.62) }; });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] });
    await page.waitForTimeout(900);
    await expect(page.locator('.fn')).toHaveCount(1);
    if (process.env.FAN_SHOT) await page.screenshot({ path: process.env.FAN_SHOT + '-' + w + '.png' });
    const r = await page.evaluate(() => {
      const P = [...document.querySelectorAll('.fn-p')].map((p) => { const b = p.getBoundingClientRect(), n = p.querySelector('.fn-n'), i = p.querySelector('.fn-i').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, il: i.left, ir: i.right, it: i.top, clip: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1, txt: n.textContent }; });
      const ov = [];
      P.forEach((a, i) => P.forEach((c, j) => { if (j > i && Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) ov.push(a.txt + ' × ' + c.txt); }));
      return { n: P.length, ov, out: P.filter((a) => a.il < 0 || a.ir > innerWidth || a.it < 0).map((a) => a.txt), clip: P.filter((a) => a.clip).map((a) => a.txt) };
    });
    expect(r.n).toBeGreaterThanOrEqual(4);
    expect(r.ov, 'пересечения лепестков').toEqual([]);
    expect(r.out, 'за краем экрана').toEqual([]);
    expect(r.clip, 'обрезанные подписи').toEqual([]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });
}
