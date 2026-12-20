// «Блокнот → Песня» (макет 13.12.2026, экран «Добавить песню в заметку»): подсказки, панель тональности, «Вручную»
import { test, expect } from './melete.js';

const songs = [
  { id: 's1', title: 'Круг', key: 'G', currentBpm: 90, created: 1 },
  { id: 's2', title: 'Мост', key: 'D', currentBpm: 72, created: 2 },
];
const page1 = () => { const now = Date.now(); return { id: 'n1', title: 'Репетиция', blocks: [{ id: 'b1', t: 'p', text: '' }], createdAt: now, updatedAt: now }; };
const withEvent = (page) => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('practice.v1'));
  s.events = [{ id: 'ev1', title: 'Служение', kind: 'concert', start: Date.now() + 86400000, end: Date.now() + 90000000, allDay: false, repeat: 'none', songs: ['s1'], stage: {} }];
  localStorage.setItem('practice.v1', JSON.stringify(s));
});
const saved = (page) => page.evaluate(() => window.__melete.store.state.settings.notebook.pages[0].blocks.map((b) => b.text).join('\n'));

test('блокнот: песня из библиотеки — подсказки, тональность со сдвигом от оригинала', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { notebook: { pages: [page1()] } } });
  await withEvent(page); await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(() => { const n = Date.now(); window.__melete.store.addSession({ id: 'x1', type: 'song', songId: 's2', start: n - 3600000, end: n - 1800000, dur: 1800, mode: 'normal' }); });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400);
  // «+» на панели — «Вставить» → «Песня»
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.click('[data-bar="add"]'); await page.waitForTimeout(400);
  await page.click('.sheet [data-m="song"]'); await page.waitForTimeout(500);
  const sh = page.locator('.sheet .nbas');
  await expect(sh).toBeVisible();
  await expect(sh.locator('[data-seg="asmode"] [data-v="lib"]')).toHaveAttribute('aria-pressed', 'true');
  // подсказки группами: часто (занятия), в сет-листе (ближайший), недавние; у песни — её тональность
  await expect(sh.locator('.nbash')).toHaveCount(3);
  await expect(sh.locator('.nbash').nth(0)).toContainText('Часто');
  await expect(sh.locator('.nbash').nth(1)).toContainText('В сет-листе');
  await expect(sh.locator('.nbash').nth(2)).toContainText('Недавние');
  await expect(sh.locator('.nbasrow[data-as-song="s2"]').first().locator('.nbaskb')).toHaveText('D');
  // до выбора песни панели тональности нет, «Вставить» недоступна
  await expect(sh.locator('.slkeys')).toHaveCount(0);
  await expect(sh.locator('[data-as-go]')).toBeDisabled();
  // выбрана песня — панель снизу: оригинал отмечен точкой и выбран, подсказка «оригинал»
  await sh.locator('.nbasrow[data-as-song="s1"]').first().click(); await page.waitForTimeout(200);
  await expect(sh.locator('.slk')).toHaveCount(12);
  await expect(sh.locator('.slk.on')).toHaveText('G');
  await expect(sh.locator('.slk[data-as-k="7"] i')).toHaveCount(1);
  await expect(sh.locator('.nbashint')).toHaveText('оригинал');
  // другая нота — сдвиг от оригинала
  await sh.locator('.slk[data-as-k="9"]').click(); await page.waitForTimeout(100);
  await expect(sh.locator('.nbashint')).toHaveText('+2 пт');
  await sh.locator('[data-as-go]').click(); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbas')).toHaveCount(0);
  await expect(page.locator('.nbt')).toHaveValue('[[Круг]] · A ');
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(800); // «скрыть клавиатуру» — блок показывается разобранным
  expect(await saved(page)).toContain('[[s:s1|Круг]] · A');
  await expect(page.locator('.nbchip[data-song="s1"]')).toContainText('Круг');
  expect(errors).toEqual([]);
});

test('блокнот: песни нет в библиотеке — «Добавить вручную» создаёт песню с тональностью и вставляет её', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs, settings: { notebook: { pages: [page1()] } } });
  await melete.openTool('notebook');
  await page.click('.nb .nbc[data-open="n1"]'); await page.waitForTimeout(400);
  // вход командой «/песня»
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await page.keyboard.type('/пес'); await page.waitForTimeout(200);
  await page.click('[data-cmd="song"]'); await page.waitForTimeout(500);
  const sh = page.locator('.sheet .nbas');
  await expect(sh).toBeVisible();
  await sh.locator('[data-as-q]').fill('Новая');
  await expect(sh.locator('.nbnone')).toBeVisible();
  await expect(sh.locator('[data-as-manual]')).toContainText('Добавить «Новая» вручную');
  await sh.locator('[data-as-manual]').click(); await page.waitForTimeout(200);
  await expect(sh.locator('[data-seg="asmode"] [data-v="man"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(sh.locator('[data-as-f="title"]')).toHaveValue('Новая');
  // без тональности — подсказка; минор, ре — «Dm»
  await expect(sh.locator('.nbashint')).toHaveText('без тональности');
  await sh.locator('[data-as-f="artist"]').fill('Хор');
  await sh.locator('[data-as-f="bpm"]').fill('84');
  await sh.locator('[data-as-f="notes"]').fill('Dm Gm A7');
  await sh.locator('[data-seg="askmode"] [data-v="min"]').click();
  await sh.locator('.slk[data-as-k="2"]').click(); await page.waitForTimeout(100);
  await expect(sh.locator('.slk.on')).toHaveText('Dm');
  // поля формы не сбрасываются при выборе тональности
  await expect(sh.locator('[data-as-f="artist"]')).toHaveValue('Хор');
  await sh.locator('[data-as-go]').click(); await page.waitForTimeout(600);
  const song = await page.evaluate(() => window.__melete.store.songs().find((s) => s.title === 'Новая'));
  expect(song).toBeTruthy();
  expect(song.artist).toBe('Хор');
  expect(song.targetBpm).toBe(84);
  expect(song.key).toBe('Dm');
  expect(song.notes).toBe('Dm Gm A7');
  await page.click('[data-bar="kb"]'); await page.waitForTimeout(800); // «скрыть клавиатуру» — блок показывается разобранным
  expect(await saved(page)).toContain('[[s:' + song.id + '|Новая]] · Dm');
  expect(errors).toEqual([]);
});
