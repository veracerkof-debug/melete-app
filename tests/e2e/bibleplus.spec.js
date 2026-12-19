// Библия (14.12.2026): закладки стихов, переход по ссылке, параллельные переводы, нумерация Псалмов.
// Встроенный Синодальный и маленький английский модуль MyBible (Пс 23 и 51, Ин 3 — по западной нумерации), собранный в тесте.
import { test, expect } from './melete.js';
import initSqlJs from 'sql.js';
import { resolve } from 'node:path';
import { closeSheet } from './biblemod.js';

const WASM = resolve('node_modules/sql.js/dist/sql-wasm.wasm');
const kjvBytes = async () => {
  const SQL = await initSqlJs({ locateFile: () => WASM }), d = new SQL.Database();
  d.run("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('description','KJV тест'),('language','en'),('russian_numbering','false');" +
    'CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);');
  const ins = (b, c, v, t) => d.run('INSERT INTO verses VALUES (?,?,?,?)', [b, c, v, t]);
  ['The LORD is my shepherd; I shall not want.', 'He maketh me to lie down in green pastures.', 'He restoreth my soul.', 'Yea, though I walk through the valley.', 'Thou preparest a table before me.', 'Surely goodness and mercy shall follow me.']
    .forEach((t, i) => ins(230, 23, i + 1, t));
  for (let v = 1; v <= 19; v++) ins(230, 51, v, v === 1 ? 'Have mercy upon me, O God.' : 'Psalm fifty-one verse ' + v);
  for (let v = 1; v <= 36; v++) ins(500, 3, v, v === 16 ? 'For God so loved the world.' : 'John three verse ' + v);
  const u = Array.from(d.export());
  d.close();
  return u;
};

// Открыть чтение (церковный режим) на месте pos; with — добавить английский модуль
const openBible = async (page, melete, { pos, kjv = false, w = 390, h = 844 }) => {
  await page.setViewportSize({ width: w, height: h });
  await melete.open({ settings: { church: true } });
  const bytes = kjv ? await kjvBytes() : null;
  await page.evaluate(async ({ bytes, pos }) => {
    const a = window.__melete;
    if (bytes) await a.files.add({ id: 'bkjv', kind: 'bible', name: 'KJV тест', size: bytes.length, type: 'application/x-sqlite3', created: Date.now(), blob: new Blob([new Uint8Array(bytes)]), meta: { type: 'bible', abbr: 'KJV', file: 'KJV.SQLite3', lang: 'en', count: 2 }, songs: [] });
    a.bible.setPos(pos);
  }, { bytes, pos });
  await melete.click('#main [data-act="bible"]'); await page.waitForTimeout(700);
  await page.waitForSelector('.bwrap .bv', { timeout: 15_000 });
};
const holdVerse = async (page, v) => { await page.locator('.bv[data-v="' + v + '"]').first().dispatchEvent('pointerdown', { clientX: 0, clientY: 0 }); await page.waitForTimeout(700); };
const search = async (page, q, enter = true) => {
  await page.click('.bbar [data-x="bsearch"]'); await page.waitForTimeout(400);
  await page.fill('.sheet .bsq', q);
  if (enter) { await page.keyboard.press('Enter'); await page.waitForTimeout(900); }
};

test('закладка: удержание стиха → «В закладки», цвет и заметка; список в поиске; переход; убрать', async ({ page, melete, errors }) => {
  await openBible(page, melete, { pos: { code: 'JOH', ch: 3, y: 0 } });
  await holdVerse(page, 16);
  await expect(page.locator('.sheet [data-vm="mark"]')).toHaveText('В закладки');
  await page.click('.sheet [data-vm="mark"]');
  await expect(page.locator('.sheet .bmkc')).toHaveCount(5);
  const sw = await page.locator('.sheet .bmkc').first().boundingBox();
  expect(sw.width).toBeGreaterThanOrEqual(40);
  await page.click('.sheet [data-mc="green"]');
  await expect(page.locator('.sheet [data-mc="green"]')).toHaveAttribute('aria-pressed', 'true');
  await page.fill('.sheet .bmkn', 'Любовь');
  await page.waitForTimeout(600);
  await closeSheet(page);
  await expect(page.locator('.bv[data-v="16"].bmk.bmk-green')).toHaveCount(1);
  const marks = await page.evaluate(() => window.__melete.bible.marks());
  expect(marks).toEqual([expect.objectContaining({ code: 'JOH', ch: 3, v: 16, c: 'green', note: 'Любовь' })]);
  expect(marks[0].t).toMatch(/возлюбил/);
  // в данных — settings.bible.marks (общие данные, в резервной копии)
  expect(await page.evaluate(() => window.__melete.store.state.settings.bible.marks.length)).toBe(1);
  // перейти в другое место, вернуться по закладке из списка (пустое поле поиска — закладки)
  await search(page, 'Пс 22');
  await expect(page.locator('.bpick')).toContainText('22');
  await page.click('.bbar [data-x="bsearch"]'); await page.waitForTimeout(400);
  await page.fill('.sheet .bsq', ''); await page.waitForTimeout(700);
  await expect(page.locator('.sheet .bmrow')).toHaveCount(1);
  await expect(page.locator('.sheet .bmrow')).toContainText('Ин 3:16');
  await expect(page.locator('.sheet .bmrow')).toContainText('Любовь');
  await page.click('.sheet .bmrow'); await page.waitForTimeout(900);
  await expect(page.locator('.bpick')).toContainText('3');
  await expect(page.locator('.bv[data-v="16"].bmk')).toHaveCount(1);
  // убрать: меню стиха теперь говорит «Закладка»
  await holdVerse(page, 16);
  await expect(page.locator('.sheet [data-vm="mark"]')).toHaveText('Закладка');
  await page.click('.sheet [data-vm="mark"]');
  await expect(page.locator('.sheet .bmkn')).toHaveValue('Любовь');
  await page.click('.sheet [data-mkdel]'); await page.waitForTimeout(600);
  await expect(page.locator('.bv.bmk')).toHaveCount(0);
  expect(await page.evaluate(() => window.__melete.bible.marks())).toEqual([]);
  expect(errors).toEqual([]);
});

test('переход по ссылке: «Иоанна 3:16-18», «Psalm 23» → Пс 22, «Ps 51:1» → Пс 50:3, «Иуд 3»', async ({ page, melete, errors }) => {
  await openBible(page, melete, { pos: { code: 'GEN', ch: 1, y: 0 } });
  await search(page, 'Иоанна 3:16-18', false);
  await expect(page.locator('.sheet .bgo')).toContainText('3:16–18');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.bpick')).toContainText('Иоанна 3');
  await expect(page.locator('.bv[data-v="17"].flash')).toHaveCount(1);
  await search(page, 'Psalm 23');
  await expect(page.locator('.bpick')).toContainText('22'); // Синодальный: западный Пс 23 — это Пс 22
  await search(page, 'Ps 51:1');
  await expect(page.locator('.bpick')).toContainText('50');
  await expect(page.locator('.bv[data-v="3"].flash')).toHaveCount(1); // надписание — стихи 1–2
  await search(page, 'Jn 3:16');
  await expect(page.locator('.bpick')).toContainText('Иоанна 3');
  // строка «Перейти» — касанием
  await search(page, 'Иуд 3', false);
  await page.click('.sheet .bgo'); await page.waitForTimeout(900);
  await expect(page.locator('.bpick')).toContainText('Иуды 1');
  // обычный поиск слов работает как раньше
  await search(page, 'так возлюбил Бог мир', false);
  await expect(page.locator('.sheet .bgo')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('параллельно: Синодальный и английский рядом, Пс 22 ↔ Ps 23, Пс 50:3 ↔ Ps 51:1; узкое — стих под стихом, широкое — колонками', async ({ page, melete, errors }) => {
  await openBible(page, melete, { pos: { code: 'PSA', ch: 22, y: 0 }, kjv: true });
  await page.click('.bbar [data-x="btr"]');
  await expect(page.locator('.sheet [data-tr2]')).toHaveCount(2); // «Нет» и KJV (основной — не предлагается)
  await page.click('.sheet [data-tr2="bkjv"]'); await page.waitForTimeout(400);
  await closeSheet(page);
  await page.waitForSelector('.bpar .bprow', { timeout: 15_000 });
  await expect(page.locator('.bbar .btr')).toHaveText('RST | KJV');
  await expect(page.locator('.bparh')).toContainText('23');
  await expect(page.locator('.bprow').first().locator('.bpb')).toContainText('The LORD is my shepherd');
  await expect(page.locator('.bprow')).toHaveCount(6);
  // узкое окно: второй перевод под стихом
  const a = await page.locator('.bprow').nth(1).locator('.bpa').boundingBox(), b = await page.locator('.bprow').nth(1).locator('.bpb').boundingBox();
  expect(b.y).toBeGreaterThan(a.y + a.height - 2);
  await expect(page.locator('.bwrap.bwide')).toHaveCount(0);
  // Пс 50: надписание (стихи 1–2) без пары, стих 3 — Ps 51:1
  await search(page, 'Пс 50');
  await page.waitForSelector('.bpar .bprow', { timeout: 15_000 });
  await expect(page.locator('.bprow').nth(2).locator('.bpb')).toContainText('Have mercy');
  await expect(page.locator('.bprow').nth(0).locator('.bpb')).toHaveText('');
  // удержание стиха в параллельном виде — меню основного стиха
  await holdVerse(page, 3);
  await expect(page.locator('.sheet [data-vm="mark"]')).toBeVisible();
  await closeSheet(page);
  // широкое окно — колонками, строки по стихам (прокрутка общая)
  await page.setViewportSize({ width: 800, height: 900 }); await page.waitForTimeout(800);
  await expect(page.locator('.bwrap.bwide')).toHaveCount(1);
  const a2 = await page.locator('.bprow').nth(2).locator('.bpa').boundingBox(), b2 = await page.locator('.bprow').nth(2).locator('.bpb').boundingBox();
  expect(Math.abs(a2.y - b2.y)).toBeLessThan(4);
  expect(b2.x).toBeGreaterThan(a2.x + a2.width - 2);
  // выключить: один перевод
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-tr2=""]'); await page.waitForTimeout(400);
  await closeSheet(page);
  await expect(page.locator('.bpar')).toHaveCount(0);
  await expect(page.locator('.bbar .btr')).toHaveText('RST');
  expect(errors).toEqual([]);
});

test('параллельно с английским основным: Ps 23 ↔ Пс 22; переход «Пс 22» в английском переводе → Ps 23', async ({ page, melete, errors }) => {
  await openBible(page, melete, { pos: { code: 'PSA', ch: 23, y: 0 }, kjv: true });
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-tr="bkjv"]'); await page.waitForTimeout(800);
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-tr2="synodal"]'); await page.waitForTimeout(400);
  await closeSheet(page);
  await page.waitForSelector('.bpar .bprow', { timeout: 15_000 });
  await expect(page.locator('.bprow').first().locator('.bpa')).toContainText('The LORD is my shepherd');
  await expect(page.locator('.bprow').first().locator('.bpb')).toContainText('Пастырь');
  await search(page, 'Пс 50:3');
  await expect(page.locator('.bpick')).toContainText('51');
  await expect(page.locator('.bv[data-v="1"].flash')).toHaveCount(1);
  expect(errors).toEqual([]);
});
