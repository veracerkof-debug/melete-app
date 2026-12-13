// Номера Стронга, словоформы, нумерация, планы MyBible, обход по книгам (13.12.2026): чистая логика + маленькие синтетические модули
import { describe, it, expect } from 'vitest';
import initSqlJs from 'sql.js';
import { resolve } from 'node:path';
import { setSqlWasm } from '../src/core/songimport.js';
import { openModule, typeOf, subheadingHTML } from '../src/core/mybible-study.js';
import { parseQuery, parseTag, tagsOf, markHTML, createTally, topWords, bySplit, booksFor, preOf } from '../src/core/strong.js';
import { fold, foldWord, formsOf, queryRegex, hitSnippet, variants, wordsOf } from '../src/core/wordforms.js';
import { numberingTable, convertRef, planTable, bookNamesOf } from '../src/core/mybible-ref.js';
import { scanStrong } from '../src/core/strongsearch.js';
import { planOf, createBible } from '../src/core/reading.js';

const WASM = resolve('node_modules/sql.js/dist/sql-wasm.wasm');
setSqlWasm(WASM);
const db = async (sql, ...rows) => { const SQL = await initSqlJs({ locateFile: () => WASM }); const d = new SQL.Database(); d.run(sql); rows.forEach(([q, a]) => d.run(q, a)); return d.export(); };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

describe('запрос и теги Стронга', () => {
  it('«G976», «h7225», «#976», «0976»; мусор — null', () => {
    expect(parseQuery('G976')).toMatchObject({ pre: 'G', n: 976, key: 'G976' });
    expect(parseQuery(' h 7225 ')).toMatchObject({ pre: 'H', n: 7225 });
    expect(parseQuery('#0976')).toMatchObject({ pre: '', n: 976 });
    expect(parseQuery('976')).toMatchObject({ pre: '', n: 976 });
    ['', 'G', 'любовь', '1234567', 'G0', 'G9 76'].forEach((x) => expect(parseQuery(x)).toBeNull());
    expect(parseTag('G0976a', 'H')).toEqual({ pre: 'G', n: 976, sfx: 'a' });
    expect(parseTag('7225', 'H')).toEqual({ pre: 'H', n: 7225, sfx: '' });
    expect(parseTag('abc')).toBeNull();
  });
  it('слово перед тегом; несколько номеров — к одному слову; без слова — пусто; незакрытый тег не роняет', () => {
    expect(tagsOf('The book<S>976</S> of the generation<S>1078</S>, <i>Jesus</i><S>2424</S>', 'G')).toEqual([
      { pre: 'G', n: 976, word: 'book' }, { pre: 'G', n: 1078, word: 'generation' }, { pre: 'G', n: 2424, word: 'Jesus' }]);
    expect(tagsOf('Родословие<S>976</S><S>1078</S> Иисуса', 'G').map((x) => [x.n, x.word])).toEqual([[976, 'Родословие'], [1078, 'Родословие']]);
    expect(tagsOf('<S>5</S>x<S>6', 'H').map((x) => x.n)).toEqual([5]);
    expect(tagsOf('', 'H')).toEqual([]);
    expect(tagsOf(null, 'H')).toEqual([]);
  });
  it('Завет по книге; книги для буквы', () => {
    expect(preOf('MAT')).toBe('G'); expect(preOf('GEN')).toBe('H'); expect(preOf('GEN', 'G')).toBe('G');
    expect(booksFor('G')).toHaveLength(27); expect(booksFor('H')).toHaveLength(39); expect(booksFor('')).toHaveLength(66);
  });
  it('подсветка слова: <mark> вокруг слова номера; разметка и сноски убраны; текст экранирован', () => {
    expect(markHTML('The book<S>976</S> of <J>the</J> son<S>5207</S><f>[1]</f> & <b>', { pre: 'G', n: 976 }, 'G', esc)).toBe('The <mark>book</mark> of the son &amp;');
    expect(markHTML('a<S>976</S>', { pre: 'H', n: 976 }, 'G', esc)).toBe('a'); // другая буква — не отмечено
    expect(markHTML('<pb/>В начале<S>7225</S> <script>', { pre: '', n: 7225 }, 'H', esc)).toBe('В <mark>начале</mark>');
  });
  it('накопитель: счётчики, по книгам, слова-переводы с частотой, потолок строк', () => {
    const t = createTally({ pre: 'G', n: 5207 }, { keep: 2 });
    t.add('kjv', 'MAT', 1, 1, 'son<S>5207</S> of David, the son<S>5207</S>', 'G');
    t.add('kjv', 'MAT', 1, 20, 'the Son<S>5207</S>', 'G');
    t.add('kjv', 'JOH', 1, 1, 'children<S>5207</S>', 'G');
    t.add('kjv', 'MAT', 2, 1, 'nothing<S>1</S>', 'G');
    expect([t.verses, t.tags, t.rows.length, t.truncated]).toEqual([3, 4, 2, true]);
    expect(topWords(t.words)).toEqual([{ w: 'son', n: 3 }, { w: 'children', n: 1 }]);
    expect(bySplit(t)).toEqual({ ot: 0, nt: 4 });
    expect(t.byBook.get('MAT')).toEqual({ verses: 2, tags: 3 });
  });
});

describe('словоформы и поиск', () => {
  it('свёртка: регистр, ё, ударение; карта индексов', () => {
    expect(foldWord('Зако́н ЁЖ')).toBe('закон еж');
    const f = fold('А́б'); expect(f.text).toBe('аб'); expect(f.map).toEqual([0, 2, 3]);
    expect(wordsOf('Так возлюбил, Бог!')).toEqual(['Так', 'возлюбил', 'Бог']);
    expect(variants('Замужней,')).toContain('замужней');
  });
  it('модуль словоформ: «замужней» → «замужний» и «замужняя»; формы стандартной формы; звёздочка снята', async () => {
    const m = await openModule(await db("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('language','ru'),('is_word_forms','true'),('description','Словоформы'); CREATE TABLE words (standard_form TEXT, variation TEXT); INSERT INTO words VALUES ('*замужний','замужней'),('замужняя','замужней'),('замужний','замужний'),('замужний','замужнему'),('Бог','Бога'),('идти','шёл');"), 'ru.dictionary.SQLite3');
    expect(m).toMatchObject({ type: 'wordforms', lang: 'ru' });
    expect(m.standard('Замужней').sort()).toEqual(['замужний', 'замужняя']);
    expect(m.standard('БОГА')).toEqual(['Бог']);     // имя собственное хранится с заглавной
    expect(m.standard('шел')).toEqual(['идти']);      // е вместо ё
    expect(m.standard('нетакого')).toEqual([]);
    expect(formsOf(m, 'замужней')).toEqual(expect.arrayContaining(['замужней', 'замужний', 'замужнему', 'замужняя']));
    const re = queryRegex('замужней', m);
    expect(hitSnippet('Она была замужний человек', re, esc)).toContain('<mark>замужний</mark>');
    expect(hitSnippet('Он был без жены', re, esc)).toBeNull();
    m.close();
  });
  it('без модуля: поиск по набранному (часть слова), фраза через любые знаки, ударение и ё не мешают', () => {
    const re = queryRegex('возлюбил Бог мир');
    expect(hitSnippet('Ибо так возлюбил Бог мир, что', re, esc)).toContain('<mark>возлюбил Бог мир</mark>');
    expect(hitSnippet('Ибо так возлюбил, Бог\nмир', re, esc)).toContain('<mark>');
    expect(hitSnippet('Люб́овь Её', queryRegex('любовь её'), esc)).toContain('<mark>');
    expect(queryRegex('')).toBeNull();
    expect(queryRegex('(((')).toBeNull(); // одни знаки — искать нечего, но и не падение
    expect(queryRegex('a.b (c')).not.toBeNull();
  });
});

describe('нумерация, планы, справочники', () => {
  it('Псалом 3: английское 3:1 = русское 3:2 и обратно; нет соответствия — null; чего нет в таблице — то же', () => {
    const t = numberingTable([{ book_number: 230, direction: 'E2R', chapter: 3, verse: 2, source_chapter: 3, source_verse: 1 }, { book_number: 230, direction: 'R2E', chapter: 3, verse: 1, source_chapter: 3, source_verse: 2 },
      { book_number: 230, direction: 'R2E', chapter: 9, verse: 21, source_chapter: 0, source_verse: 0 }]);
    expect(convertRef(t, 'en', 'ru', 'PSA', 3, 1)).toEqual({ ch: 3, v: 2 });
    expect(convertRef(t, 'ru', 'en', 'PSA', 3, 2)).toEqual({ ch: 3, v: 1 });
    expect(convertRef(t, 'ru', 'en', 'PSA', 9, 0)).toEqual({ ch: 9, v: 0 });
    expect(convertRef(t, 'ru', 'en', 'PSA', 5, 5)).toEqual({ ch: 5, v: 5 });
    expect(convertRef(t, 'ru', 'ru', 'PSA', 3, 2)).toEqual({ ch: 3, v: 2 });
    expect(convertRef(null, 'en', 'ru', 'PSA', 3, 1)).toEqual({ ch: 3, v: 1 });
  });
  it('план: дни по порядку, утро и вечер вместе, диапазон глав, второканонические и мусор пропущены', () => {
    const d = planTable([
      { day: 2, evening: 0, item: 1, book_number: 470, start_chapter: 3, end_chapter: 4 },
      { day: 1, evening: 1, item: 1, book_number: 230, start_chapter: 1, end_chapter: null },
      { day: 1, evening: 0, item: 1, book_number: 470, start_chapter: 1, end_chapter: 2 },
      { day: 4, evening: 0, item: 1, book_number: 999, start_chapter: 1, end_chapter: 1 },
      { day: 5, evening: 0, item: 1, book_number: 480, start_chapter: 16, end_chapter: 99 },
      { day: 0, book_number: 470, start_chapter: 1 }, { day: 'x' }, null]);
    expect(d[0]).toEqual(['MAT.1', 'MAT.2', 'PSA.1']);
    expect(d[1]).toEqual(['MAT.3', 'MAT.4']);
    expect(d[2]).toEqual([]);
    expect(d[3]).toEqual([]);
    expect(d[4]).toEqual(['MAR.16']);
  });
  it('модуль «план»: таблица дней, название по языку; тип по таблицам', async () => {
    const m = await openModule(await db("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('description','New Testament'),('description_ru','Новый Завет'); CREATE TABLE reading_plan (day NUMERIC, evening NUMERIC, item NUMERIC, book_number NUMERIC, start_chapter NUMERIC, start_verse NUMERIC, end_chapter NUMERIC, end_verse NUMERIC); INSERT INTO reading_plan VALUES (1,0,1,470,1,NULL,2,NULL),(2,0,1,470,3,NULL,3,NULL);"), 'NT-p.plan.SQLite3');
    expect(m.type).toBe('plan');
    expect(m.table()).toEqual([['MAT.1', 'MAT.2'], ['MAT.3']]);
    expect(m.titleIn('ru')).toBe('Новый Завет'); expect(m.titleIn('uz')).toBe('New Testament');
    m.close();
  });
  it('план из модуля подключается к планам чтения: дни, чужие ключи отброшены, замена по файлу, удаление', () => {
    const st = { settings: {} }, b = createBible({ state: st, settingsChanged() {}, persist() {} });
    const id = b.addTablePlan({ name: 'НЗ', days: [['MAT.1', 'MAT.2'], [], ['MAT.3']], fid: 'f1' });
    expect(id).toMatch(/^m/);
    expect(st.settings.bible.plan).toBe(id);          // плана не было — стал текущим
    const p = planOf(st.settings.bible);
    expect(p.days).toBe(3); expect(p.day(0)).toEqual(['MAT.1', 'MAT.2']); expect(p.day(1)).toEqual([]);
    expect(b.addTablePlan({ name: 'НЗ 2', days: [['MAR.1']], fid: 'f1' })).toBe(id); // тот же файл — заменяет
    expect(st.settings.bible.custom).toHaveLength(1);
    st.settings.bible.custom[0].table = ['MAT.1 XXX.9 GEN.1'];
    expect(planOf(st.settings.bible, id).day(0)).toEqual(['MAT.1', 'GEN.1']);
    expect(b.addTablePlan({ name: 'пусто', days: [[], []] })).toBeNull();
    b.removeTablePlan('f1');
    expect(st.settings.bible.custom).toHaveLength(0);
    expect(st.settings.bible.plan).toBeNull();
  });
  it('справочные данные: нумерация и названия книг на языке', async () => {
    const m = await openModule(await db("CREATE TABLE en_ru_numbering (book_number NUMBER, direction TEXT, chapter NUMBER, verse NUMBER, source_chapter NUMBER, source_verse NUMBER); INSERT INTO en_ru_numbering VALUES (230,'E2R',3,2,3,1); CREATE TABLE book_names (language TEXT, book_number NUMERIC, book_name TEXT); INSERT INTO book_names VALUES ('ru',470,'Мф'),('ru',470,'Матфея'),('en',470,'Matt');"), 'ReferenceData.SQLite3');
    expect(m.type).toBe('reference');
    expect(convertRef(m.numberingTable(), 'en', 'ru', 'PSA', 3, 1)).toEqual({ ch: 3, v: 2 });
    expect(m.bookNames('ru')).toEqual({ MAT: ['Мф', 'Матфея'] });
    expect(bookNamesOf([], 'ru')).toEqual({});
    m.close();
  });
  it('неизвестная схема — «не поддерживается» без падения; тип по таблицам', async () => {
    await expect(openModule(await db('CREATE TABLE foo (a TEXT)'), 'x.SQLite3')).rejects.toMatchObject({ reason: 'unknown' });
    expect(typeOf(['info', 'words'], { is_word_forms: 'true' })).toBe('wordforms');
    expect(typeOf(['dictionary', 'info'])).toBe('dictionary');
    expect(typeOf(['reading_plan', 'info'])).toBe('plan');
    expect(typeOf(['x'])).toBeNull();
  });
});

describe('словари и заголовки', () => {
  it('словарь статей и лексикон Стронга различаются по info и по темам', async () => {
    const mk = (info, topics) => db('CREATE TABLE info (name TEXT, value TEXT);' + info + "CREATE TABLE dictionary (topic TEXT, definition TEXT); INSERT INTO dictionary VALUES " + topics.map((x) => "('" + x + "','текст')").join(',') + ';');
    expect((await openModule(await mk('', ['замужний', 'любовь']), 'a.dictionary.SQLite3')).strong).toBe(false);
    expect((await openModule(await mk('', ['G976', 'H7225', '12']), 'a.dictionary.SQLite3')).strong).toBe(true);
    expect((await openModule(await mk("INSERT INTO info VALUES ('is_strong','false');", ['G976']), 'a.dictionary.SQLite3')).strong).toBe(false);
    expect((await openModule(await mk("INSERT INTO info VALUES ('type','Strong lexicon');", ['x']), 'a.dictionary.SQLite3')).strong).toBe(true);
  });
  it('ссылки подзаголовков с диапазоном: подпись «Лк 3:23–38», переход на начало; мусор в <x> не роняет', () => {
    const h = subheadingHTML('Родословие <x>490 3:23-38</x>; <x>480 1:1-2:3</x> <x>zzz</x> <x>999 1:1</x>');
    expect(h).toContain('data-href="B:490 3:23">Лк 3:23–38</a>');
    expect(h).toContain('Мк 1:1–2:3');
    expect(h).not.toContain('B:999'); expect(h).not.toContain('<x>');
  });
});

describe('обход по книгам', () => {
  const kjv = () => db("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('strong_numbers','true'),('language','en'); CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);" +
    "INSERT INTO verses VALUES (10,1,1,'In the beginning<S>7225</S> God<S>430</S>'),(10,1,2,'x<S>17225</S>'),(470,1,1,'The book<S>976</S> of Jesus<S>2424</S>'),(470,1,2,'the son<S>5207</S>'),(470,2,1,'His book<S>976</S>'),(480,1,1,'no tags');");
  it('G976: только Новый Завет; 17225 не принимается за 7225; прогресс по книгам', async () => {
    const m = await openModule(await kjv(), 'KJV.SQLite3'), prog = [];
    const r = await scanStrong([{ id: 'kjv', open: async () => m }], { pre: 'G', n: 976 }, { onProgress: (p) => prog.push(p.done) });
    expect(r.tally.verses).toBe(2); expect(r.tally.tags).toBe(2);
    expect(r.tally.rows.map((x) => x.code + x.ch + ':' + x.v)).toEqual(['MAT1:1', 'MAT2:1']);
    expect(prog.at(-1)).toBe(2); // книги модуля, где есть что искать (МАТ, МАР)
    const h = await scanStrong([{ id: 'kjv', open: async () => m }], { pre: 'H', n: 7225 }, {});
    expect(h.tally.verses).toBe(1); expect(h.tally.rows[0].code).toBe('GEN');
    const both = await scanStrong([{ id: 'kjv', open: async () => m }], { pre: '', n: 7225 }, {});
    expect(both.tally.verses).toBe(1);
    m.close();
  });
  it('отмена останавливает; сбой модуля и книги не обрывают остальные; закрытие вызывается', async () => {
    const m = await openModule(await kjv(), 'KJV.SQLite3'), ac = new AbortController(), closed = [];
    const r = await scanStrong([{ id: 'bad', open: async () => { throw new Error('нет файла'); } }, { id: 'kjv', open: async () => m, close: () => closed.push(1) }], { pre: 'G', n: 976 },
      { signal: ac.signal, onProgress: (p) => { if (p.done === 1) ac.abort(); } });
    expect(r.cancelled).toBe(true); expect(r.failed.map((x) => x.src)).toEqual(['bad']); expect(closed).toEqual([1]);
    const bad = { open: async () => ({ books: { MAT: 1 }, strongHits() { throw new Error('база повреждена'); } }) };
    const r2 = await scanStrong([{ id: 'bk', ...bad }], { pre: 'G', n: 1 }, {});
    expect(r2.failed).toHaveLength(1); expect(r2.cancelled).toBe(false);
    m.close();
  });
  it('оригинал: слова-леммы считаются отдельно от переводов', async () => {
    const o = await openModule(await db("CREATE TABLE info (name TEXT, value TEXT); INSERT INTO info VALUES ('strong_numbers','true'),('language','Original'); CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT); INSERT INTO verses VALUES (470,1,1,'βιβλος<S>976</S> γενεσεως<S>1078</S>');"), 'Orig.SQLite3');
    expect(o.orig).toBe(true);
    const r = await scanStrong([{ id: 'o', open: async () => o }], { pre: 'G', n: 976 }, {});
    expect(topWords(r.tally.lemmas)).toEqual([{ w: 'βιβλος', n: 1 }]); expect(r.tally.words.size).toBe(0);
    o.close();
  });
});
