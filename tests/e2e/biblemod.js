// Общее для e2e Библии: модуль MyBible, собранный в тесте (sql.js), и открытие чтения с ним
import initSqlJs from 'sql.js';
import { resolve } from 'node:path';

const WASM = resolve('node_modules/sql.js/dist/sql-wasm.wasm');
export const moduleBytes = async () => {
  const SQL = await initSqlJs({ locateFile: () => WASM }), d = new SQL.Database();
  d.run("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('description','NRT тест'),('language','ru');" +
    'CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);' +
    'CREATE TABLE footnotes (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, marker TEXT, text TEXT);' +
    "INSERT INTO footnotes VALUES (470,23,1,'[146]','Букв.: «сказал им»');");
  d.run('INSERT INTO verses VALUES (470,23,1,?)', ['Тогда Иисус<f>[146]</f> обратился к народу.']);
  d.run('INSERT INTO verses VALUES (470,23,2,?)', ['Книжники сидят<f>[147] Букв.: «воссели» на <i>седалище</i> Моисея</f>.']);
  d.run('INSERT INTO verses VALUES (470,23,3,?)', ['Всё, что скажут<f>[148]</f> вам.']);
  const u = Array.from(d.export());
  d.close();
  return u;
};

export const closeSheet = async (page) => { await page.evaluate(async () => { (await import('/src/ui/index.js')).closeTopSheet(); }); await page.waitForTimeout(600); };
export const openNrt = async (page, melete, w = 390, h = 844) => {
  await page.setViewportSize({ width: w, height: h });
  await melete.open({ settings: { church: true } });
  const bytes = await moduleBytes();
  await page.evaluate(async (bytes) => {
    const a = window.__melete;
    await a.files.add({ id: 'bnrt', kind: 'bible', name: 'NRT тест', size: bytes.length, type: 'application/x-sqlite3', created: Date.now(), blob: new Blob([new Uint8Array(bytes)]), meta: { type: 'bible', abbr: 'NRT', file: 'NRT.SQLite3', lang: 'ru', count: 1 }, songs: [] });
    a.bible.setPos({ code: 'MAT', ch: 23, y: 0 });
  }, bytes);
  await melete.click('#main [data-act="bible"]'); await page.waitForTimeout(700);
  await page.waitForSelector('.bwrap .bv', { timeout: 15_000 });
  await page.click('.bbar [data-x="btr"]');
  await page.click('.sheet [data-tr="bnrt"]');
  await page.waitForSelector('.bv sup.bfn', { timeout: 15_000 });
};

