// Замечания автора 02.01.2027: Сцена (секундомер вверху, крутилки по экрану), сет-лист (плотнее, текстом), Библия на главной, вставки блокнота
import { test, expect } from './melete.js';
const shot = (page, n) => (process.env.SHOTDIR ? page.screenshot({ path: process.env.SHOTDIR + '/' + n + '.png' }) : null);
const T = ['Виноградная Лоза - Узум Новдаси', 'ИИСУС КАМЕНЬ МОЙ / ISO HAYOT TOSHIM', 'Он сильный Бог израиля - The Lord', 'Прыжок вперед', 'Ты Тот кем я дышу - Сен ҳаёт нафасим - This is the air I breathe', 'Буюкларнинг буюгисан', 'Иешуа (Мой Возлюбленный) - Менинг Севгилим - My Beloved'];
const K = ['Dm', 'G', 'Am', 'E', 'A', 'Em', ''];
const songs = () => T.map((title, i) => ({ id: 's' + i, title, key: K[i], ...(i ? {} : { keys: ['Dm', 'Am'], len: 245 }), artist: i === 2 ? 'Randy Rothwell' : '', notes: 'Am F\nСлова\nC G', targetBpm: i === 5 ? 90 : 0, created: 1 }));
const ev = () => ({ id: 'e1', title: '', kind: 'service', start: new Date(2027, 0, 3, 10).getTime(), end: new Date(2027, 0, 3, 11).getTime(), songs: [...T.keys()].map((i) => 's' + i), stage: {} });
async function open(page, melete, settings = {}) {
  await page.setViewportSize({ width: 412, height: 906 });
  await melete.open({ songs: songs(), settings: { church: true, ...settings } });
  await page.evaluate((e) => { const a = window.__melete; a.store.state.events = [e]; a.store.save(); }, ev());
}

test('сет-лист: одна тональность, длительность у песни, «+», плотные строки, копия текстом', async ({ page, melete, errors }) => {
  await open(page, melete);
  await page.evaluate(() => import('/src/core/screens/setlists.js').then((m) => m.setlistEditor(window.__melete, 'e1'))); await page.waitForTimeout(3600);
  expect(await page.locator('.slkeyb').allInnerTexts()).toEqual(['Dm', 'G', 'Am', 'E', 'A', 'Em', '~Am']);
  await expect(page.locator('.slbarv, .slchipb')).toHaveCount(0);
  await expect(page.locator('.slrow .slst').first()).toContainText('4:05'); await expect(page.locator('.slrow .slst').nth(1)).toContainText('~3:30');
  await expect(page.locator('[data-slgo]')).toHaveText('Сцена');
  for (const h of await page.locator('.slrow.song').evaluateAll((a) => a.map((e) => e.getBoundingClientRect().height))) expect(h).toBeLessThanOrEqual(54);
  await shot(page, 'sl1');
  // длительность правится у песни
  await page.locator('.slkeyb').nth(1).click(); await page.waitForTimeout(400);
  await page.click('[data-slst="len"][data-d="1"]'); await page.waitForTimeout(250); await shot(page, 'sl2');
  expect(await page.evaluate(() => window.__melete.store.songById('s1').len)).toBe(225);
  await page.locator('.slsheet [data-close]').click(); await page.waitForTimeout(400);
  await expect(page.locator('.slrow .slst').nth(1)).toContainText('3:45');
  // текстом
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('[data-slmenu]'); await page.waitForTimeout(300); await page.locator('.hmenu button', { hasText: 'Скопировать текстом' }).click(); await page.waitForTimeout(500);
  await shot(page, 'sl3');
  await page.click('[data-seg="sltx"] [data-v="plain"]'); await page.waitForTimeout(200); await shot(page, 'sl4');
  await page.click('[data-sltcopy]'); await page.waitForTimeout(300);
  const txt = await page.evaluate(() => navigator.clipboard.readText());
  expect(txt).toContain('1. Виноградная Лоза - Узум Новдаси — Dm\n2. ИИСУС КАМЕНЬ МОЙ / ISO HAYOT TOSHIM — G');
  expect(errors).toEqual([]);
});

test('сцена: секундомер вверху, крутилок убранных блоков нет', async ({ page, melete, errors }) => {
  await open(page, melete, { layout: { stage: { hidden: ['tempo', 'drums', 'pads'] } } });
  await page.evaluate(() => { const a = window.__melete; a.output.candidates = () => [{}]; return import('/src/core/screens/stage.js').then((m) => m.openStage(a, 'e1', 0)); }); await page.waitForTimeout(3600);
  expect(await page.locator('.sgbar [data-sgkn]').evaluateAll((a) => a.map((e) => e.dataset.sgkn))).toEqual(['all', 'media', 'pad', 'arp', 'glide']);
  for (const w of [360, 390, 412]) {
    await page.setViewportSize({ width: w, height: 906 }); await page.waitForTimeout(200);
    for (const time of ['0:07', '1:02:03']) {
      await page.evaluate((v) => { const e = document.querySelector('[data-tmv]'); e.textContent = v; e.parentElement.classList.toggle('h', v.length > 5); }, time);
      const r = await page.locator('.sgtop button').evaluateAll((a) => a.map((e) => { const b = e.getBoundingClientRect(); return [e.className, b.left, b.right]; }));
      r.forEach((b, i) => { expect(b[2], w + ' ' + time + ' ' + b[0]).toBeLessThanOrEqual(w); if (i) expect(b[1], w + ' ' + time + ' ' + b[0] + ' поверх').toBeGreaterThanOrEqual(r[i - 1][2] - 0.5); });
      expect(await page.locator('.sgchm').evaluate((e) => e.getBoundingClientRect().right - e.closest('.sgmid').getBoundingClientRect().right), w + ' ' + time).toBeLessThanOrEqual(0.5);
    }
    await page.waitForTimeout(600); await shot(page, 'st' + w);
  }
  await melete.hold('[data-sgtmr]', 800); await page.waitForTimeout(400); await shot(page, 'st-set');
  await page.locator('label:has([data-sw="sgtm:timer"])').click(); await page.locator('.sheet [data-close]').click(); await page.waitForTimeout(400);
  await expect(page.locator('[data-sgtmr]')).toHaveCount(0);
  await expect(page.locator('.sgbar [data-sgkn]')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('главная: карточка Библии — кольцо, неделя, вся Библия; блокнот: вставки карточками', async ({ page, melete, errors }) => {
  const now = Date.now(), read = { 'GEN.1': now, 'GEN.2': now - 86400000 * 9, 'JHN.3': now - 1000 };
  await open(page, melete, { bible: { plan: null, start: null, read, pos: { code: 'JOH', ch: 3 }, norm: { on: true, kind: 'ch', n: 3, order: 'free', from: 'GEN.1', since: '2026-12-01' } },
    notebook: { gone: {}, pages: [{ id: 'p0', title: 'Идеи', createdAt: 1, updatedAt: 1, blocks: [] }, { id: 'p1', title: '03.01.2027', createdAt: 1, updatedAt: 2, blocks: [
      { id: 'b1', t: 'p', text: '[[s:s1|x]]' }, { id: 'b2', t: 'p', text: '[[s:s4|x]] · G' }, { id: 'b3', t: 'ol', text: '[[s:s6|x]]' }, { id: 'b4', t: 'p', text: '[[p:p0|Идеи]]' },
      { id: 'b5', t: 'setlist', sl: 'e1', snap: { title: 'Служение', songs: [{ id: 's1', title: 'Река', key: 'G' }] } }, { id: 'b6', t: 'p', text: 'Начать с [[s:s4|x]] и сразу дальше, без паузы' }] }] } });
  await page.waitForTimeout(3200);
  const c = page.locator('.hread.hbib'); await expect(c).toBeVisible();
  await expect(c).toContainText('2/3'); await expect(c).toContainText('из 1189 глав'); await expect(c.locator('.hbw > span')).toHaveCount(7);
  await shot(page, 'home');
  await melete.openTool('notebook'); await page.waitForTimeout(500);
  if ((await page.locator('.nbtitle').count()) === 0) await page.locator('.nb [data-main] [data-open="p1"]').first().click();
  await page.waitForTimeout(500);
  await expect(page.locator('.nbb .nbcard')).toHaveCount(4);
  const L = await page.locator('.nbb.p .nbcard, .nbb .nbset').evaluateAll((a) => a.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
  L.forEach((x) => expect(x).toEqual(L[0])); // все вставки — по одной линии
  await expect(page.locator('[data-b="b2"] .nbcx')).toHaveText('G'); await expect(page.locator('[data-b="b1"] .nbcx')).toHaveText('G');
  await expect(page.locator('[data-b="b6"] .nbchip')).toHaveCount(1);
  await shot(page, 'nb');
  await melete.hold('[data-b="b1"] .nbcard', 700); await page.waitForTimeout(300);
  await page.locator('.hmenu button', { hasText: 'Править строку' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('.nbt')).toBeVisible();
  expect(errors).toEqual([]);
});
