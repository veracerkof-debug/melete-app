// Шторка «Звук пианино» с графическими регуляторами (ui/gfx.js, слово автора 13.12.2026): характер, громкость и «Зал», кривая «удар — спад — хвост»,
// линия тона; без прокрутки; прежние настройки звука меняются теми же полями патча, двойное касание — значение пресета
import { test, expect } from './melete.js';

const open = async (page, melete) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['piano']);
  await page.waitForSelector('.pbar');
  await melete.click('[data-x="psound"]');
  await page.waitForSelector('.synsheet .pgx');
  await page.waitForTimeout(500);
};

test('пианино: шторка звука — графика, без прокрутки, клавиатура на месте', async ({ page, melete, errors }) => {
  await open(page, melete);
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const sel of ['.pgx-xy [data-gx="xy"]', '.pgx-main [data-gx="hs"]', '[data-gx="env"]', '[data-gx="eq"]', '.mkbar', '[data-psave]', '[data-pq]', '.slots']) expect(await page.locator('.synsheet ' + sel).count(), sel).toBeGreaterThan(0);
  expect(await page.locator('.synsheet [data-kn], .synsheet .knob').count()).toBe(0); // крутилок нет
  const m = await page.evaluate(() => { const el = document.querySelector('.synsheet'); return [el.scrollHeight, el.clientHeight]; });
  await page.screenshot({ path: process.env.PIANO_SHOT || 'test-results/pianogfx.png' });
  expect(m[0], 'шторка не уходит в прокрутку').toBeLessThanOrEqual(m[1] + 1);
  // у каждого звука свои настройки (ручек разное число) — экран собирается по ним и тоже не прокручивается
  const ids = await page.evaluate(() => [...document.querySelectorAll('.synsheet [data-bpre]')].map((b) => b.dataset.bpre));
  expect(ids.length).toBeGreaterThan(8);
  for (const id of ids) {
    await page.evaluate((id) => document.querySelector('.synsheet [data-bpre="' + id + '"]').click(), id);
    await page.waitForTimeout(120);
    const r = await page.evaluate(() => { const el = document.querySelector('.synsheet'); return [el.scrollHeight, el.clientHeight, document.querySelectorAll('.synsheet .pgx .gp').length]; });
    expect(r[0], id + ': без прокрутки').toBeLessThanOrEqual(r[1] + 1);
    expect(r[2], id + ': регуляторы есть').toBeGreaterThan(6);
    if (id === 'wair') await page.screenshot({ path: (process.env.PIANO_SHOT || 'test-results/pianogfx.png').replace('.png', '-air.png') });
  }
  expect(errors).toEqual([]);
});

test('пианино: графика правит поля звука; двойное касание — как в пресете', async ({ page, melete, errors }) => {
  await open(page, melete);
  const patch = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('practice.v1.tools') || '{}'); return s; });
  const cen = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
  // «Характер»: касание у правого края — яркость выше
  const xy = await cen('.synsheet [data-gx="xy"] .gxy-s');
  await page.mouse.click(xy[2].x + xy[2].width * 0.9, xy[2].y + xy[2].height * 0.2);
  // громкость — ползунок
  const hs = await cen('.synsheet .pgx-main [data-gx="hs"] .gtr');
  await page.mouse.click(hs[2].x + hs[2].width * 0.3, hs[1]);
  // тон: тянем левую точку вверх
  const eq = await cen('.synsheet [data-gx="eq"] .gi');
  await page.mouse.move(eq[2].x + eq[2].width * 60 / 358, eq[1]); await page.mouse.down();
  await page.mouse.move(eq[2].x + eq[2].width * 60 / 358, eq[2].y + 6, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(200);
  const vals = await page.evaluate(() => { const g = (k) => +document.querySelector('.synsheet .gp[data-pk="' + k + '"]').dataset.kv; return { vol: g('vol'), eqlo: g('eqlo') }; });
  expect(vals.eqlo).toBeGreaterThan(6);
  expect(vals.vol).toBeLessThan(0.6);
  const saved = await page.evaluate(() => JSON.stringify(window.__melete.store.all ? window.__melete.store.all() : {}).length);
  void saved;
  // двойное касание по линии тона — ноль
  await page.mouse.dblclick(eq[2].x + eq[2].width * 0.5, eq[1]);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => +document.querySelector('.synsheet .gp[data-pk="eqlo"]').dataset.kv)).toBe(0);
  // кривая: тянем точку «хвост» — поле rel меняется
  const rel0 = await page.evaluate(() => +document.querySelector('.synsheet .gp[data-r="p3"]').dataset.kv);
  const env = await cen('.synsheet [data-gx="env"] .gi');
  await page.mouse.move(env[2].x + env[2].width * 0.55, env[2].y + env[2].height * 0.65); await page.mouse.down();
  await page.mouse.move(env[2].x + env[2].width * 0.9, env[2].y + env[2].height * 0.65, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(() => +document.querySelector('.synsheet .gp[data-r="p3"]').dataset.kv)).not.toBe(rel0);
  expect(errors).toEqual([]);
});
