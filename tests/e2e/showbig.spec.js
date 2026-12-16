// Большой вид блоков Пульта выступления (слово автора 29.11.2026): на ступенях l и xl блоки показывают больше функций,
// на обычных — всё как было. Размеры — в данных раскладки (device.show.layout), формат прежний.
import { test, expect } from './melete.js';

function wavBytes(sec = 6, sr = 8000) {
  const n = sec * sr, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 8) * 3000), true);
  return [...b];
}
const T = '.session .pane[data-tool="show"] ';
const sizes = (ids, z) => ({ order: [], hidden: [], size: Object.fromEntries(ids.map((i) => [i, z])) });
const setLayout = (page, z) => page.evaluate((z) => {
  const s = window.__melete.device.show, mk = (ids) => ({ order: [], hidden: [], size: Object.fromEntries(ids.map((i) => [i, z])) });
  s.layout = z ? { pads: mk(['bed', 'drums', 'sounds', 'dock']), desk: mk(['picks', 'wave', 'cues', 'ctl', 'knobs']) } : {};
  window.__melete.saveDevice();
}, z);
const goPage = async (page, p) => { await page.click(T + '[data-page="' + (p === 'pads' ? 'desk' : 'pads') + '"]'); await page.waitForTimeout(200); await page.click(T + '[data-page="' + p + '"]'); await page.waitForTimeout(300); };
const cnt = (page, sel) => page.locator(T + sel).count();

async function setup(page, melete) {
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open();
  await melete.free('F', ['show']);
  await page.waitForFunction(() => !document.querySelector('.session .modload'), null, { timeout: 15_000 });
  await page.click(T + '[data-x="evnew"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.click(T + '[data-x="progsheet"]');
  await page.click('.sheet [data-x="numnew"]');
  await page.fill('.sheet [data-f="title"]', 'Первая');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(async (bytes) => {
    const app = window.__melete; await app.files.ready;
    await app.files.add({ id: 'shtrk', name: 'Минус.wav', type: 'audio/wav', kind: 'audio', blob: new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), dur: 6, created: Date.now() });
    const ev = app.device.show.events.find((e) => !e.deleted), n = ev.numbers[0];
    n.kind = 'track'; n.file = 'shtrk'; app.saveDevice();
  }, wavBytes());
}

test('пульт, обычные ступени: ничего лишнего', async ({ page, melete, errors }) => {
  test.setTimeout(100_000);
  await setup(page, melete);
  expect(await cnt(page, '.shbx')).toBe(0);
  await goPage(page, 'pads');
  expect(await cnt(page, '.shbx')).toBe(0);
  expect(errors).toEqual([]);
});

test('пульт, ступень l: «Эфир» — настройки номера и все громкости; «Звуки» — фон и банк', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await setup(page, melete);
  await setLayout(page, 1.6);
  await goPage(page, 'desk');
  await page.click(T + '.shpick[data-pick] >> nth=0'); await page.waitForTimeout(300);
  // номер: эквалайзер, тональность, темп; метка в текущей точке
  expect(await cnt(page, '[data-bneq]')).toBeGreaterThanOrEqual(3);
  await page.locator(T + '[data-bn="shift"]').fill('2'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.events.find((e) => !e.deleted).numbers[0].shift)).toBe(2);
  await page.locator(T + '[data-bn="tempo"]').fill('0.9'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.events.find((e) => !e.deleted).numbers[0].tempo)).toBeCloseTo(0.9, 2);
  await page.click(T + '[data-bneq="warm"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.events.find((e) => !e.deleted).numbers[0].eq)).toBe('warm');
  // громкости по отдельности: трек, фон, звуки (общая — в полосе)
  for (const k of ['deck', 'bed', 'pads']) expect(await cnt(page, '.shbx [data-vol="' + k + '"]')).toBe(1);
  await page.locator(T + '.shbx [data-vol="bed"]').fill('33'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.bedLevel)).toBe(33);
  expect(await cnt(page, '[data-bsf]')).toBe(0); // это ступень xl
  // «Звуки»: тембр, созвучие и громкость пэда фона; настройки банка
  await goPage(page, 'pads');
  expect(await cnt(page, '[data-bsnd]')).toBe(3);
  await page.click(T + '[data-bchord="min"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.bed.pad.chord)).toBe('min');
  await page.locator(T + '.shbx [data-s="padlvl"]').fill('30'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.bed.pad.level)).toBe(30);
  expect(await cnt(page, '[data-bbank]')).toBeGreaterThanOrEqual(1);
  const small = await page.evaluate(() => [...document.querySelectorAll('.shbx .shchip')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 39.5).map((b) => b.textContent));
  expect(small).toEqual([]);
  if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/showbig-l-pads.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('пульт, ступень xl: время «Стоп все», «Ведущий», плавные вход и уход, шум фона', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await setup(page, melete);
  await setLayout(page, 2.2);
  await goPage(page, 'desk');
  await page.click(T + '.shpick[data-pick] >> nth=0'); await page.waitForTimeout(300);
  expect(await cnt(page, '[data-bn="fadeIn"]')).toBe(1);
  expect(await cnt(page, '[data-bn="fadeOut"]')).toBe(1);
  await page.click(T + '[data-bsf="4"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.stopFade)).toBe(4);
  await page.click(T + '[data-bld="15"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.leadDb)).toBe(15);
  await page.locator(T + '[data-bn="fadeIn"]').fill('3'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.show.events.find((e) => !e.deleted).numbers[0].fadeIn)).toBe(3);
  if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/showbig-xl-desk.png', fullPage: true });
  expect(errors).toEqual([]);
});
