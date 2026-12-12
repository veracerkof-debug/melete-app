// «Блокнот» (12.12.2026): страница из шаблона, ввод блоков, ссылка на песню по «[[», аккорды с тональностью, дата → календарь, список, удаление
import { test, expect } from './melete.js';

test('блокнот: страница, блоки, песня по «[[», аккорды, дата в календарь, поиск, удаление', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await melete.open({ songs: [{ id: 's1', title: 'Круг', notes: 'Am F C G', targetBpm: 90 }] });
  await melete.openTool('notebook');
  // пустой блокнот: сразу шаблоны карточками (светские — «Служения» нет)
  await expect(page.locator('.nb [data-tpl]')).toHaveCount(3);
  await expect(page.locator('.nb [data-tpl="service"]')).toHaveCount(0);
  await page.click('.nb [data-tpl="rehearsal"]'); await page.waitForTimeout(300);
  await expect(page.locator('.nbtitle')).toHaveValue('Репетиция');
  await expect(page.locator('.nbb.h')).toHaveCount(4);
  // очистить и писать в первый абзац (после первого заголовка): касание блока включает ввод
  await page.click('.nbb.p .nbx'); await page.waitForTimeout(200);
  await expect(page.locator('.nbt')).toBeFocused();
  await page.keyboard.type('Сыграть ');
  await page.keyboard.type('[['); await page.waitForTimeout(500);
  await expect(page.locator('.sheet .nbc[data-pick="s1"]')).toBeVisible();
  await page.click('.sheet .nbc[data-pick="s1"]'); await page.waitForTimeout(500);
  await expect(page.locator('.nbt')).toHaveValue('Сыграть [[Круг]] ');
  await page.keyboard.type('завтра в 18:00'); await page.keyboard.press('Enter');
  await page.keyboard.type('Am F C G'); await page.waitForTimeout(100);
  // команда «/»: задача
  await page.keyboard.press('Enter');
  await page.keyboard.type('/зад'); await page.waitForTimeout(200);
  await expect(page.locator('[data-cmd="todo"]')).toBeVisible();
  await page.click('[data-cmd="todo"]'); await page.waitForTimeout(200);
  await page.keyboard.type('Выучить мост');
  // закрыть ввод: блоки показываются разобранными — чип песни, дата, аккорды и тональность строки
  await page.click('.nbtitle'); await page.waitForTimeout(100);
  await page.click('.nbb.h .nbx'); await page.waitForTimeout(200);
  await page.click('.nbtitle'); await page.waitForTimeout(200);
  await expect(page.locator('.nbchip[data-song="s1"]')).toContainText('Круг');
  await expect(page.locator('.nbdate')).toHaveText('завтра в 18:00');
  await expect(page.locator('.nbch')).toHaveCount(4);
  await expect(page.locator('.nbkey')).toBeVisible();
  await expect(page.locator('.nbb.todo')).toHaveCount(2); // шаблонная «Итог» и новая
  // дата → календарь
  await page.click('.nbdate'); await page.waitForTimeout(400);
  await page.click('.sheet [data-save]'); await page.waitForTimeout(400);
  const ev = await page.evaluate(() => window.__melete.store.state.events.filter((e) => !e.deleted));
  expect(ev.length).toBe(1);
  expect(ev[0].allDay).toBe(false);
  expect(new Date(ev[0].start).getHours()).toBe(18);
  // ссылка на песню открывает занятие по песне
  await page.click('.nbchip[data-song="s1"]'); await page.waitForTimeout(900);
  expect(await page.evaluate(() => !!(window.__melete.active && window.__melete.active.songId === 's1'))).toBe(true);
  // данные сохранены в общих данных (резервная копия), без потерь
  const saved = await page.evaluate(() => { const p = window.__melete.store.state.settings.notebook.pages; return { n: p.length, text: p[0].blocks.map((b) => b.text).join('|') }; });
  expect(saved.n).toBe(1);
  expect(saved.text).toContain('[[s:s1|Круг]]');
  expect(saved.text).toContain('Am F C G');
  expect(errors).toEqual([]);
});

test('блокнот: список, поиск и удаление страницы с подтверждением', async ({ page, melete, errors }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const now = Date.now();
  const pg = (id, title, text, ago) => ({ id, title, blocks: [{ id: id + 'b', t: 'p', text }], createdAt: now - ago, updatedAt: now - ago });
  await melete.open({ settings: { notebook: { pages: [pg('n1', 'Репетиция', 'Взять каподастр', 1000), pg('n2', 'Идеи', 'Новый припев', 2000)] } } });
  await melete.openTool('notebook');
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(2);
  await expect(page.locator('.nb .nbc[data-open]').first()).toContainText('Репетиция');
  await page.fill('[data-f="q"]', 'припев'); await page.waitForTimeout(200);
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(1);
  await expect(page.locator('.nb .nbc[data-open]')).toContainText('Идеи');
  await page.fill('[data-f="q"]', 'нет такого'); await page.waitForTimeout(200);
  await expect(page.locator('.nbnone')).toBeVisible();
  await page.fill('[data-f="q"]', ''); await page.waitForTimeout(200);
  // удержание карточки — меню «Удалить», подтверждение
  await melete.hold('.nb .nbc[data-open="n2"]');
  await page.click('.hmenu .dng'); await page.waitForTimeout(300);
  await page.click('.ask [data-k="yes"]'); await page.waitForTimeout(400);
  await expect(page.locator('.nb .nbc[data-open]')).toHaveCount(1);
  expect(await page.evaluate(() => window.__melete.store.state.settings.notebook.pages.map((p) => p.id))).toEqual(['n1']);
  expect(errors).toEqual([]);
});
