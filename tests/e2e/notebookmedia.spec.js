// «Блокнот» (14.12.2026): живой сет-лист (вставка, состав со своей тональностью, удалённый — снимок) и фото в заметке через выбор файла
import { test, expect } from './melete.js';

const songs = [
  { id: 's1', title: 'Круг', key: 'G', currentBpm: 90, created: 1 },
  { id: 's2', title: 'Мост', key: 'D', currentBpm: 72, created: 2 },
];
const page1 = () => { const now = Date.now(); return { id: 'n1', title: 'Репетиция', blocks: [{ id: 'b1', t: 'p', text: '' }], createdAt: now, updatedAt: now }; };
const withEvent = (page) => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('practice.v1'));
  s.events = [{ id: 'ev1', title: 'Служение', kind: 'concert', start: Date.now() + 86400000, end: Date.now() + 90000000, allDay: false, repeat: 'none', songs: ['s1', 's2'], stage: {} }];
  localStorage.setItem('practice.v1', JSON.stringify(s));
});
// PNG 1×1
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('блокнот: живой сет-лист — вставка, состав, удалённый показывает снимок', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { notebook: { pages: [page1()] } } });
  await withEvent(page); await page.reload(); await page.waitForTimeout(1200);
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400);
  // касание абзаца — ввод; «+» на панели — «Вставить» → «Сет-лист» → выбор (по умолчанию «Живой»)
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.click('[data-bar="add"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="setlist"]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet [data-seg="slmode"] [data-v="live"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('.sheet [data-m="ev1"]'); await page.waitForTimeout(500);
  const card = page.locator('.nbset[data-sl="ev1"]');
  await expect(card).toBeVisible();
  await expect(card.locator('.nbsets li')).toHaveCount(2);
  await expect(card).toContainText('Круг');
  await expect(card).toContainText('Мост');
  await expect(card.locator('.nbsetx.live')).toBeVisible();
  const saved = await page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.find((b) => b.t === 'setlist'));
  expect(saved.sl).toBe('ev1');
  expect(saved.snap.songs.map((x) => x.id)).toEqual(['s1', 's2']);
  // касание блока открывает сет-лист
  await card.click(); await page.waitForTimeout(800);
  await expect(page.locator('.sleditor')).toBeVisible();
  await page.locator('.sleditor [data-close]').first().click(); await page.waitForTimeout(600);
  // сет-лист удалён: блок остаётся со снимком и пометкой «удалён»
  await page.evaluate(async () => { const m = await import('/src/core/calendar.js'); m.deleteEvent(window.__melete.store, 'ev1'); });
  await page.reload(); await page.waitForTimeout(1200);
  await melete.openTool('notebook');
  const nOpen = await page.locator('.nb .nbc[data-open="n1"]').count();
  if (nOpen) { await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400); }
  const gone = page.locator('.nbset.gone[data-sl="ev1"]');
  await expect(gone).toBeVisible();
  await expect(gone.locator('.nbsets li')).toHaveCount(2);
  await expect(gone).toContainText('Круг');
  expect(errors).toEqual([]);
});

test('блокнот: фото в заметке через выбор файла — в хранилище медиатеки, блок ссылается на него', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { notebook: { pages: [page1()] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400);
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  // «Вставить» → «Видео / фото» — шторка с выбором; сам выбор файла в Playwright — setInputFiles на скрытом поле
  await page.click('[data-bar="add"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="camera"]'); await page.waitForTimeout(400);
  await expect(page.locator('.sheet [data-m="photo"]')).toBeVisible();
  await expect(page.locator('.sheet [data-m="video"]')).toBeVisible();
  await page.locator('.sheet:not(.leaving) [data-close]').last().click(); await page.waitForTimeout(500);
  await page.setInputFiles('.nb input[data-nbfile]', { name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForTimeout(1200);
  await expect(page.locator('.nbph[data-mph] img')).toBeVisible();
  const st = await page.evaluate(() => {
    const a = window.__melete, b = a.store.state.settings.notebook.pages[0].blocks.find((x) => x.t === 'media');
    const ph = a.files.list('photo');
    return { mk: b && b.mk, text: b && b.text, n: ph.length, nb: ph[0] && ph[0].nb, id: ph[0] && ph[0].id, inAudio: a.files.list('audio').length };
  });
  expect(st.mk).toBe('photo');
  expect(st.n).toBe(1);
  expect(st.nb).toBe('n1');
  expect(st.text).toContain('[[r:' + st.id + '|');
  expect(st.inAudio).toBe(0); // фото не попадает в список звука и видео
  // касание фото — на весь экран
  await page.click('.nbph[data-mph]'); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbphv img')).toBeVisible();
  expect(errors).toEqual([]);
});
