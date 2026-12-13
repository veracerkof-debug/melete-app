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


/* ---------- модули для слова, Стронга, поиска, планов (13.12.2026): маленькие, собираются в тесте ---------- */
const make = async (sql, rows = []) => {
  const SQL = await initSqlJs({ locateFile: () => WASM }), d = new SQL.Database();
  d.run(sql);
  rows.forEach(([q, a]) => d.run(q, a));
  const u = Array.from(d.export());
  d.close();
  return u;
};
const VER = 'CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);';
const INFO = (kv) => 'CREATE TABLE info (name TEXT, value TEXT); ' + Object.entries(kv).map(([k, v]) => "INSERT INTO info VALUES ('" + k + "','" + v + "');").join('');
// 150 стихов (Матфея 1–5) с «и» (G2532): список длиннее одной страницы — «Показать ещё»
const many = (f) => { const r = []; for (let c = 1; c <= 5; c++) for (let v = 1; v <= 30; v++) r.push(['INSERT INTO verses VALUES (470,?,?,?)', [c, v, f(c, v)]]); return r; };
export const MODS = {
  kjv: async () => make(INFO({ description: 'KJV тест', language: 'en', strong_numbers: 'true' }) + VER, many((c, v) => (c === 1 && v === 1 ? 'The book<S>976</S> of the generation<S>1078</S> of Jesus<S>2424</S>' : 'and<S>2532</S> son<S>5207</S> number ' + c + ' ' + v))),
  orig: async () => make(INFO({ description: 'Orig тест', language: 'Original', strong_numbers: 'true' }) + VER, many((c, v) => (c === 1 && v === 1 ? 'βιβλος<S>976</S> γενεσεως<S>1078</S>' : 'και<S>2532</S> υιος<S>5207</S>'))),
  rusyn: async () => make(INFO({ description: 'Перевод ru', language: 'ru' }) + VER, [['INSERT INTO verses VALUES (470,1,1,?)', ['Она была замужней женщиной и жила одна.']], ['INSERT INTO verses VALUES (470,1,2,?)', ['Любовь не мыслит зла, но радуется истине.']], ['INSERT INTO verses VALUES (470,5,3,?)', ['Блаженны нищие духом.']]]),
  forms: async () => make(INFO({ description: 'Словоформы тест', language: 'ru', is_word_forms: 'true' }) + "CREATE TABLE words (standard_form TEXT, variation TEXT); INSERT INTO words VALUES ('замужний','замужней'),('замужний','замужний'),('любовь','любви');"),
  dict1: async () => make(INFO({ description: 'Словарь один', language: 'ru' }) + "CREATE TABLE dictionary (topic TEXT, definition TEXT); INSERT INTO dictionary VALUES ('замужний','<b>Первый:</b> имеющий мужа');"),
  dict2: async () => make(INFO({ description: 'Словарь два', language: 'ru' }) + "CREATE TABLE dictionary (topic TEXT, definition TEXT); INSERT INTO dictionary VALUES ('замужний','Второй: состоящая в браке');"),
  xrefs: async () => make(INFO({ description: 'Ссылки тест', russian_numbering: 'false' }) + 'CREATE TABLE cross_references (book NUMERIC, chapter NUMERIC, verse NUMERIC, verse_end NUMERIC, book_to NUMERIC, chapter_to NUMERIC, verse_to_start NUMERIC, verse_to_end NUMERIC, votes NUMERIC); INSERT INTO cross_references VALUES (470,1,1,0,470,1,2,0,10),(470,1,1,0,470,5,3,0,90);'),
  subs: async () => make(INFO({ description: 'Подзаголовки тест' }) + 'CREATE TABLE subheadings (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, order_if_several NUMERIC, subheading TEXT); INSERT INTO subheadings VALUES (470,1,2,0,\'Родословие <x>490 3:23-38</x>\');'),
  plan: async () => make(INFO({ description: 'NT plan', description_ru: 'Новый Завет за три дня' }) + 'CREATE TABLE reading_plan (day NUMERIC, evening NUMERIC, item NUMERIC, book_number NUMERIC, start_chapter NUMERIC, start_verse NUMERIC, end_chapter NUMERIC, end_verse NUMERIC); INSERT INTO reading_plan VALUES (1,0,1,470,1,NULL,2,NULL),(2,0,1,470,3,NULL,3,NULL),(3,0,1,480,1,NULL,1,NULL);'),
  strange: async () => make('CREATE TABLE foo (a TEXT);'),
};
const META = {
  kjv: { type: 'bible', abbr: 'KJV', file: 'KJV.SQLite3', lang: 'en', count: 1, strong: true, orig: false },
  orig: { type: 'bible', abbr: 'Orig', file: 'Orig.SQLite3', lang: 'Original', count: 1, strong: true, orig: true },
  rusyn: { type: 'bible', abbr: 'RUS', file: 'RUS.SQLite3', lang: 'ru', count: 1 },
  forms: { type: 'wordforms', abbr: 'ru', file: 'ru.dictionary.SQLite3', lang: 'ru' },
  dict1: { type: 'dictionary', abbr: 'D1', file: 'D1.dictionary.SQLite3', lang: 'ru' },
  dict2: { type: 'dictionary', abbr: 'D2', file: 'D2.dictionary.SQLite3', lang: 'ru' },
  xrefs: { type: 'crossreferences', abbr: 'X', file: 'X.crossreferences.SQLite3', lang: '' },
  subs: { type: 'subheadings', abbr: 'S', file: 'S.subheadings.SQLite3', lang: '' },
};
const NAME = { kjv: 'KJV тест', orig: 'Orig тест', rusyn: 'Перевод ru', forms: 'Словоформы тест', dict1: 'Словарь один', dict2: 'Словарь два', xrefs: 'Ссылки тест', subs: 'Подзаголовки тест' };

// Открыть Библию (церковный режим) с набором модулей; выбрать перевод tr (ключ из MODS), если задан
export const openWith = async (page, melete, keys, { tr = null, w = 390, h = 844, pos = { code: 'MAT', ch: 1, y: 0 } } = {}) => {
  await page.setViewportSize({ width: w, height: h });
  await melete.open({ settings: { church: true } });
  const recs = [];
  for (const k of keys) recs.push({ k, bytes: await MODS[k]() });
  await page.evaluate(async ({ recs, META, NAME, pos }) => {
    const a = window.__melete;
    for (const r of recs) await a.files.add({ id: 'b' + r.k, kind: 'bible', name: NAME[r.k], size: r.bytes.length, type: 'application/x-sqlite3', created: Date.now(), blob: new Blob([new Uint8Array(r.bytes)]), meta: META[r.k], songs: [] });
    a.bible.setPos(pos);
  }, { recs, META, NAME, pos });
  await melete.click('#main [data-act="bible"]'); await page.waitForTimeout(700);
  await page.waitForSelector('.bwrap .bv', { timeout: 15_000 });
  if (tr) {
    await page.click('.bbar [data-x="btr"]');
    await page.click('.sheet [data-tr="b' + tr + '"]');
    await page.waitForSelector('.bv', { timeout: 15_000 });
    await page.waitForTimeout(500);
  }
};
// Центр слова в тексте (для двойного касания и удержания)
export const wordPoint = (page, word, sel = '.btext') => page.evaluate(({ word, sel }) => {
  const w = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const i = n.textContent.indexOf(word);
    if (i < 0) continue;
    const r = document.createRange(), k = i + Math.floor(word.length / 2);
    r.setStart(n, k); r.setEnd(n, k + 1);
    const b = r.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  return null;
}, { word, sel });
export const dbl = async (page, word) => { const p = await wordPoint(page, word); if (!p) throw new Error('слово не найдено: ' + word); await page.mouse.dblclick(p.x, p.y); await page.waitForTimeout(500); };
