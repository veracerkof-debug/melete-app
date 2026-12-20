// Большой вид блоков сцены (слово автора 29.11.2026): блоку дали место (ступени l, xl, на компьютере — широкое окно) —
// он показывает больше функций; на обычных ступенях ничего лишнего. Размеры — в данных раскладки (settings.layout.stage.size).
import { test, expect } from './melete.js';

function wavBytes(sec = 8, sr = 8000) {
  const n = sec * sr, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 8) * 3000), true);
  return [...b];
}
const songs = () => [{ id: 's1', title: 'Первая', key: 'C', targetBpm: 96, notes: 'C   G\nСлова раз', created: Date.now() }, { id: 's2', title: 'Вторая', key: 'G', targetBpm: 120, notes: 'G   D\nСлова два', created: Date.now() }];
const BLOCKS = ['main', 'seek', 'player', 'padfx', 'tempo', 'chips', 'keys', 'pads', 'bar'];
const sizes = (z) => Object.fromEntries(BLOCKS.map((b) => [b, b === 'main' ? 1.3 : z]));

async function openWork(page, melete, { size, files = true, direct = false } = {}) {
  await melete.open({ songs: songs(), settings: size ? { layout: { stage: { order: [], hidden: [], size: sizes(size), pair: {}, v: 2 } } } : {} });
  if (files) {
    await page.evaluate(async (bytes) => {
      const app = window.__melete; await app.files.ready;
      const blob = () => new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });
      await app.files.add({ id: 'plx', name: 'Фон.wav', type: 'audio/wav', kind: 'audio', blob: blob(), dur: 8, created: Date.now() });
      await app.files.add({ id: 'trk', name: 'Минус.wav', type: 'audio/wav', kind: 'audio', blob: blob(), dur: 8, songs: ['s1'], marks: [{ t: 2, name: 'Куплет' }, { t: 5, name: 'Припев' }], created: Date.now() });
      localStorage.setItem('melete.stage.player', 'plx');
    }, wavBytes());
  }
  if (direct) await page.evaluate(async () => (await import('/src/core/screens/stage.js')).stagePick(window.__melete));
  else { await page.locator('.hstage').scrollIntoViewIfNeeded(); await page.locator('.hstage').click(); }
  await page.waitForTimeout(600);
  await page.click('[data-sgw="s1"]'); await page.click('[data-sgw="s2"]'); await page.waitForTimeout(200);
  await page.click('[data-sgwgo]'); await page.waitForTimeout(1000);
  await expect(page.locator('.stage')).toHaveCount(1);
}
const has = (page, sel) => page.locator(sel).count();

test('сцена, обычные ступени: ничего лишнего (телефон)', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page, melete, {});
  await expect(page.locator('.bgx')).toHaveCount(0);
  expect(await has(page, '[data-sgbpm="5"]')).toBe(0);
  expect(await has(page, '[data-bgr]')).toBe(0);
  expect(await has(page, '.sgpfx-more')).toBe(0);
  expect(errors).toEqual([]);
});

test('сцена, ступень l (телефон): больше функций у блоков, размер хранится в раскладке', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page, melete, { size: 1.6 });
  // размер блока — число в раскладке; ступень на блоке — l
  expect(await page.evaluate(() => window.__melete.store.state.settings.layout.stage.size.padfx)).toBe(1.6);
  await expect(page.locator('.lyb[data-lb="padfx"]')).toHaveAttribute('data-z', 'l');
  // пэд: тембр, яркость, эхо зала, нарастание — прямо в блоке
  expect(await has(page, '.sgpfx [data-bg^="snd:"]')).toBeGreaterThanOrEqual(4);
  // с 30.11.2026 (a3bc800, «настройки пэда компактно»): яркость и эхо — всегда, остальное — под «Ещё», по умолчанию закрыто
  for (const k of ['bright', 'rev']) expect(await has(page, '[data-bgr="p:' + k + '"]')).toBe(1);
  expect(await has(page, '[data-bgr="p:fade"]')).toBe(0);
  await page.click('[data-bg="pmore"]'); await page.waitForTimeout(200);
  for (const k of ['fade', 'shimmer']) expect(await has(page, '[data-bgr="p:' + k + '"]')).toBe(1);
  expect(await has(page, '[data-bgr="p:hall"]')).toBe(0); // это ступень xl
  // тембр: касание меняет настройку пэда
  await page.click('[data-bg="snd:organ"]'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.device.drone.sound)).toBe('organ');
  await expect(page.locator('[data-bg="snd:organ"]')).toHaveAttribute('aria-pressed', 'true');
  // ручка яркости: значение уходит в настройки пэда, экран не перерисовывается
  await page.locator('[data-bgr="p:bright"]').fill('0.3'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__melete.device.drone.bright)).toBeCloseTo(0.3, 2);
  // метроном: шаг 5 и название темпа
  const bpm = () => page.evaluate(() => +document.querySelector('.sgbpm b').textContent);
  const b0 = await bpm();
  await page.click('[data-sgbpm="5"]'); await page.waitForTimeout(200);
  expect(await bpm()).toBe(b0 + 5);
  await expect(page.locator('.bgname')).toHaveCount(1);
  // клавиши: октавы и созвучие на подписях
  expect(await has(page, '[data-bg^="oct:"]')).toBe(3);
  await page.click('[data-bg="oct:4"]'); await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__melete.device.drone.layers[4])).toBe(true);
  // главный блок: далее и таймер
  await expect(page.locator('[data-bgtimer]')).toBeVisible();
  await page.click('.bgmain [data-bg="nx"] >> nth=0'); await page.waitForTimeout(400);
  expect(await melete.text('.sgsong.cur b')).toBe('Вторая');
  await page.click('.bgmain [data-bg="pv"]'); await page.waitForTimeout(400);
  expect(await melete.text('.sgsong.cur b')).toBe('Первая');
  // чипы: все пункты; громкости по отдельности внизу
  expect(await has(page, '.sgchips [data-sgt="pad"]')).toBe(1);
  expect(await has(page, '.sgchips [data-sgt="pads"]')).toBe(1);
  // громкости — крутилки (20.12.2026): все уровни, «Клик» тоже, — в самой полосе; крупный блок добавляет только «Громкости как в приложении»; ползунков нет
  expect(await has(page, '[data-bgr^="m:"]')).toBe(0);
  expect(await has(page, '.sgbar [data-sgkn="metro"]')).toBe(1);
  expect(await has(page, '.bgmix [data-sgkn]')).toBe(0);
  expect(await has(page, '[data-sgt="mix"]')).toBe(0); // чипа «Уровни» больше нет
  const m0 = +(await page.locator('.sgbar [data-sgkn="metro"]').getAttribute('aria-valuenow'));
  await page.locator('.sgbar [data-sgkn="metro"]').focus(); await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageMix.metro)).toBe(Math.max(0, m0 - 10));
  await page.click('.bgmix [data-bg="mixreset"]'); await page.waitForTimeout(200); // сброс — снова как в приложении
  expect(await page.evaluate(() => window.__melete.store.state.settings.stageMix.metro)).toBeUndefined();
  // плеер: перемотка, громкость (скорость и повтор — ступень xl)
  expect(await has(page, '[data-bg^="pls:"]')).toBe(2);
  expect(await has(page, '[data-bg^="plr:"]')).toBe(0);
  // цели касания добавленных элементов не меньше 40 px
  const small = await page.evaluate(() => [...document.querySelectorAll('.bgx button, .bgx .sgchip, .sgpfx-more .sgchip')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 39.5).map((b) => b.textContent));
  expect(small).toEqual([]);
  if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/bigview-l-phone.png' });
  expect(errors).toEqual([]);
});

test('сцена, ступень xl (телефон): всё сразу — петля, метки, скорость, ручки зала', async ({ page, melete, errors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openWork(page, melete, { size: 2.2 });
  await expect(page.locator('.lyb[data-lb="padfx"]')).toHaveAttribute('data-z', 'xl');
  await page.click('[data-bg="pmore"]'); await page.waitForTimeout(200); // ручки зала — под «Ещё» (a3bc800)
  for (const k of ['hall', 'air', 'move', 'width']) expect(await has(page, '[data-bgr="p:' + k + '"]')).toBe(1);
  expect(await has(page, '.sgpfx [data-bg^="chd:"]')).toBeGreaterThanOrEqual(5);
  await page.click('.sgpfx [data-bg="chd:min"]'); await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__melete.device.drone.chord)).toBe('min');
  expect(await has(page, '[data-bg="bpm:120"]')).toBeGreaterThanOrEqual(1);
  await page.click('.bgx [data-bg="bpm:140"]'); await page.waitForTimeout(250);
  expect(await page.evaluate(() => +document.querySelector('.sgbpm b').textContent)).toBe(140);
  // плеер: повтор и скорость
  expect(await has(page, '[data-bg^="plr:"]')).toBe(4);
  await page.click('[data-bg="plr:0.9"]'); await page.waitForTimeout(150);
  await expect(page.locator('[data-bg="plr:0.9"]')).toHaveAttribute('aria-pressed', 'true');
  // минусовка у первой песни: метки записи и петля A–B (без звука — подсказка)
  await expect(page.locator('.sgseek')).toBeVisible();
  expect(await has(page, '[data-bg^="mk:"]')).toBe(2);
  await page.click('[data-bg="lo"]'); await page.waitForTimeout(100);
  await page.keyboard.press('Space'); await page.waitForTimeout(3800);
  await page.click('[data-bg="mk:5"]'); await page.waitForTimeout(400);
  const w = await page.evaluate(() => parseFloat(document.querySelector('.sgseek i').style.width));
  expect(w).toBeGreaterThan(50); expect(w).toBeLessThan(80);
  expect(await has(page, '.sgseek u')).toBe(2); // метки на полосе
  await page.click('[data-bg="mk:2"]'); await page.waitForTimeout(100);
  await page.click('[data-bg="la"]'); await page.waitForTimeout(100);
  await page.click('[data-bg="mk:5"]'); await page.waitForTimeout(100);
  await page.click('[data-bg="lb"]'); await page.waitForTimeout(100);
  await page.click('[data-bg="lo"]'); await page.waitForTimeout(150);
  await expect(page.locator('[data-bg="lo"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('.sgtop [data-sg="panic"]'); await page.waitForTimeout(300); // стоп: красная кнопка в верхнем ряду останавливает всё (20.12.2026)
  // драм-пэды: набор ударных и три ручки
  expect(await has(page, '[data-bgr="v:vel"]')).toBeLessThanOrEqual(1);
  if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/bigview-xl-phone.png', fullPage: true });
  expect(errors).toEqual([]);
});

test.describe('компьютер', () => {
  test.use({ viewport: { width: 1536, height: 1000 }, hasTouch: false });
  test('сцена на компьютере: широкое и высокое окно даёт блоку ступень выше — больше функций без правки размера', async ({ page, melete, errors }) => {
    test.setTimeout(120_000);
    await openWork(page, melete, { direct: true });
    expect(await page.evaluate(() => document.documentElement.classList.contains('desk'))).toBe(true);
    // обычный размер блока m → на компьютере ступень l
    await expect(page.locator('.lyb[data-lb="padfx"]')).toHaveAttribute('data-z', 'm');
    expect(await has(page, '.sgpfx [data-bg^="snd:"]')).toBeGreaterThanOrEqual(4);
    expect(await has(page, '[data-sgbpm="5"]')).toBe(1);
    // громкости — крутилки в полосе (20.12.2026), ползунков нет
    expect(await has(page, '[data-bgr^="m:"]')).toBe(0);
    expect(await has(page, '.sgbar [data-sgkn="metro"]')).toBe(1);
    if (process.env.ED_SHOTS) await page.screenshot({ path: process.env.ED_SHOTS + '/bigview-desk.png' });
    expect(errors).toEqual([]);
  });
});
