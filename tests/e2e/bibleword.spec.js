// Библия: слово под пальцем, карточка Стронга, поиск номера, словоформы, модули всех видов (13.12.2026).
// Модули — маленькие, собираются в тесте (tests/e2e/biblemod.js).
import { test, expect } from './melete.js';
import { openWith, closeSheet, dbl, wordPoint } from './biblemod.js';

const done = (page) => page.waitForFunction(() => !/Просмотрено/.test((document.querySelector('.sheet .bsst') || { textContent: '' }).textContent) && !!document.querySelector('.sheet .bsst'), null, { timeout: 20_000 });

test('двойное касание слова с номером → «Слово» → номер → карточка: оригинал, счёт, как переводится, где ещё и «Показать ещё»', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['kjv', 'orig'], { tr: 'kjv' });
  await expect(page.locator('.bv[data-v="1"] sup.bs').first()).toHaveText('976');
  await dbl(page, 'book');
  await expect(page.locator('.sheet .bwchip')).toHaveText(['G976']);
  const chip = await page.locator('.sheet .bwchip').boundingBox();
  expect(chip.height).toBeGreaterThanOrEqual(44);
  await page.click('.sheet .bwchip');
  await expect(page.locator('.sheet .blex')).toHaveText('βιβλος'); // слово оригинала — из модуля «Orig»
  await done(page);
  await expect(page.locator('.sheet .bstats')).toContainText('НЗ');
  await expect(page.locator('.sheet .bhow')).toContainText('book');
  await expect(page.locator('.sheet .bbars i')).toHaveCount(66);
  await page.click('.sheet [data-where]');
  await page.waitForSelector('.sheet .bshit', { timeout: 15_000 });
  await expect(page.locator('.sheet .bshit mark').first()).toHaveText('book');
  await closeSheet(page); await closeSheet(page); await closeSheet(page);
  // «и» (G2532): 150 стихов, первая порция — 60, «Показать ещё» добавляет
  await page.click('.bbar [data-x="bsearch"]');
  await page.fill('.bsq', 'g2532');
  await page.keyboard.press('Enter');
  await done(page);
  await expect(page.locator('.sheet .bshit')).toHaveCount(60);
  await page.click('.sheet [data-more]');
  await expect(page.locator('.sheet .bshit')).toHaveCount(120);
  await page.click('.sheet [data-sw="and"]'); // «как выражается»: фильтр по слову-переводу
  await expect(page.locator('.sheet .bshit').first()).toBeVisible();
  // строка результата → стих в чтении
  await page.locator('.sheet .bshit').first().click(); await page.waitForTimeout(700);
  await expect(page.locator('.sheet')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('меню стиха: «Слова стиха» — номера без жеста (для скринридера и при выключенном жесте)', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['kjv'], { tr: 'kjv' });
  const num = await page.locator('.bv[data-v="1"] sup.bs').first().boundingBox();
  await page.mouse.click(num.x + num.width / 2, num.y + num.height / 2); // касание самого номера — сразу карточка
  await expect(page.locator('.sheet .snav .t').last()).toHaveText('G976');
  await closeSheet(page);
  await page.locator('.bv[data-v="1"]').dispatchEvent('pointerdown', { clientX: 0, clientY: 0 });
  await page.waitForTimeout(700);
  await page.click('.sheet [data-vm="words"]');
  await expect(page.locator('.sheet [data-vw]')).toHaveCount(3);
  await page.locator('.sheet [data-vw]').first().click();
  await expect(page.locator('.sheet .snav .t').last()).toHaveText('G976');
  expect(errors).toEqual([]);
});

test('слово без номера: словарная форма через словоформы, статья словаря, выбор словаря запоминается', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['rusyn', 'forms', 'dict1', 'dict2'], { tr: 'rusyn' });
  await dbl(page, 'замужней');
  await expect(page.locator('.sheet .bwform')).toContainText('замужний');
  await expect(page.locator('.sheet .bartb')).toContainText('Первый');
  await page.click('.sheet [data-wd="1"]');
  await expect(page.locator('.sheet .bartb')).toContainText('Второй');
  await closeSheet(page);
  await dbl(page, 'замужней'); // выбор словаря запомнен по языку
  await expect(page.locator('.sheet .bartb')).toContainText('Второй');
  await page.click('.sheet [data-wf="copy"]');
  await expect(page.locator('.toast')).toBeVisible();
  expect(errors).toEqual([]);
});

test('нет словаря — понятная подсказка; жест «Удержание» и «Выключен»', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['rusyn'], { tr: 'rusyn' });
  await dbl(page, 'женщиной');
  await expect(page.locator('.sheet .ftr')).toContainText('Нет словаря');
  await closeSheet(page);
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-seg="bwg"] [data-v="off"]');
  await closeSheet(page);
  await dbl(page, 'женщиной');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-seg="bwg"] [data-v="long"]');
  await closeSheet(page);
  await dbl(page, 'женщиной');
  await expect(page.locator('.sheet')).toHaveCount(0); // двойное касание в режиме удержания ничего не открывает
  const p = await wordPoint(page, 'женщиной');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
  await expect(page.locator('.sheet .bwform, .sheet .ftr')).not.toHaveCount(0);
  await expect(page.locator('.sheet .snav .t')).toContainText('женщиной');
  expect(errors).toEqual([]);
});

test('поиск: слово находит словоформу; номер Стронга — кнопка и список; нет модулей Стронга — подсказка', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['rusyn', 'forms'], { tr: 'rusyn' });
  await page.click('.bbar [data-x="bsearch"]');
  await page.fill('.bsq', 'замужний');
  await page.keyboard.press('Enter');
  await expect(page.locator('.bshit mark')).toHaveText('замужней', { timeout: 15_000 }); // «замужний» → «замужней» по словоформам
  await page.fill('.bsq', 'G976');
  await expect(page.locator('.sheet [data-strongq]')).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.sheet .ftr')).toContainText('номерами Стронга');
  expect(errors).toEqual([]);
});

test('перекрёстные ссылки по убыванию голосов и заголовки-ссылки нажимаемы', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['rusyn', 'xrefs', 'subs'], { tr: 'rusyn' });
  await expect(page.locator('.bsub a.blink')).toHaveText('Лк 3:23–38');
  await page.locator('.bv[data-v="1"] sup.bxr').click();
  await expect(page.locator('.sheet button.cell').first()).toContainText('Мф 5:3'); // 90 голосов — первой, 10 — второй
  await page.locator('.sheet button.cell').first().click(); await page.waitForTimeout(600);
  await expect(page.locator('.bpick')).toContainText('5');
  await expect(page.locator('.bv.flash, .bv[data-v="3"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('модули: план .plan подключается к планам чтения; неизвестный файл — мягкое сообщение; словари и справочники видны в списке', async ({ page, melete, errors }) => {
  await openWith(page, melete, ['rusyn', 'forms', 'dict1']);
  const { MODS } = await import('./biblemod.js');
  const plan = Buffer.from(await MODS.plan()), strange = Buffer.from(await MODS.strange());
  await page.click('.bbar [data-x="btr"]');
  for (const [name, buffer, wait] of [['NT-p.plan.SQLite3', plan, /План подключён/], ['foo.SQLite3', strange, /не поддерживается/]]) {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.sheet [data-tradd]')]);
    await fc.setFiles({ name, mimeType: 'application/x-sqlite3', buffer });
    await expect(page.locator('.toast').last()).toContainText(wait, { timeout: 15_000 });
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.sheet')).toContainText('Планы чтения');
  await expect(page.locator('.sheet')).toContainText('Словоформы');
  const st = await page.evaluate(() => { const b = window.__melete.bible.st(), c = (b.custom || [])[0]; return { plan: b.plan, name: c && c.name, id: c && c.id, days: c && c.table.length, d1: c && c.table[0] }; });
  expect(st).toMatchObject({ name: 'Новый Завет за три дня', days: 3, d1: 'MAT.1 MAT.2' });
  expect(st.plan).toBe(st.id);
  expect(st.id[0]).toBe('m'); // не «c»: правка «своего плана» его не затронет
  // чтение дня по плану — из модуля
  const r = await page.evaluate(() => { const b = window.__melete.bible; return b.today(Date.now()); });
  expect(r.keys).toEqual(['MAT.1', 'MAT.2']);
  // удаление модуля убирает и план
  await page.locator('.sheet .cell', { hasText: 'Новый Завет за три дня' }).locator('[data-moddel]').click();
  await page.click('.ask [data-k="yes"]');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.__melete.bible.st().custom || []).length)).toBe(0);
  expect(errors).toEqual([]);
});
