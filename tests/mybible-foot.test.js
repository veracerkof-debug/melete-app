// Сноски MyBible (13.12.2026): метка и текст внутри стиха, заметки в таблицах модуля, порядок поиска, терпимый разбор
import { describe, it, expect } from 'vitest';
import initSqlJs from 'sql.js';
import { resolve } from 'node:path';
import { setSqlWasm } from '../src/core/songimport.js';
import { renderVerse, openModule } from '../src/core/mybible-study.js';
import { splitFootBody, embeddedFootnotes, pickNoteSchema, noteSQL, byMarker, findFootnote, normMarker } from '../src/core/mybible-foot.js';

const WASM = resolve('node_modules/sql.js/dist/sql-wasm.wasm');
setSqlWasm(WASM);
const db = async (sql, ...rows) => { const SQL = await initSqlJs({ locateFile: () => WASM }); const d = new SQL.Database(); d.run(sql); rows.forEach(([q, a]) => d.run(q, a)); return d.export(); };

describe('метка и текст сноски', () => {
  it('splitFootBody: метка, метка с текстом, текст без метки, мусор', () => {
    expect(splitFootBody('[146]')).toEqual({ marker: '[146]', text: '' });
    expect(splitFootBody('[1] Или: «любовь»')).toEqual({ marker: '[1]', text: 'Или: «любовь»' });
    expect(splitFootBody('*')).toEqual({ marker: '*', text: '' });
    expect(splitFootBody('Букв.: «сердце»')).toEqual({ marker: '*', text: 'Букв.: «сердце»' });
    expect(splitFootBody('12')).toEqual({ marker: '12', text: '' });
    expect(splitFootBody('')).toEqual({ marker: '', text: '' });
    expect(splitFootBody(null)).toEqual({ marker: '', text: '' });
    expect(normMarker(' [ 146 ] ')).toBe('146');
  });
  it('renderVerse: метка, метка с текстом внутри, подпись для экранных дикторов; Стронг, <t>, курсив, вложенные и незакрытые теги', () => {
    expect(renderVerse('Слово<f>[146]</f>')).toBe('Слово<sup class="bfn" data-fn="[146]">[146]</sup>');
    expect(renderVerse('Слово<f>[1] Или: «х»</f>', { footLabel: 'Сноска' })).toBe('Слово<sup class="bfn" data-fn="[1]" data-ft="Или: «х»" role="button" tabindex="0" aria-label="Сноска [1]">[1]</sup>');
    expect(renderVerse('<t>цитата<S>123</S></t> и <i>курсив <e>вложенный</e></i><f>[2]</f>', { prefix: 'G' }))
      .toBe('<span class="bq">цитата<sup class="bs" data-s="G123">123</sup></span> и <span class="bins">курсив <span class="bem">вложенный</span></span><sup class="bfn" data-fn="[2]">[2]</sup>');
    // незакрытые теги и обрывки не падают и не оставляют открытых span
    for (const bad of ['<f>[1', '<f>', 'a<i>b', '<S>12', 'x</f>', '<t><t>', '<<f>>[1]</f>', '<f>[1]</f></f>', '<f><f>[1]</f>']) {
      const h = renderVerse(bad);
      expect((h.match(/<span/g) || []).length).toBe((h.match(/<\/span>/g) || []).length);
    }
  });
  it('embeddedFootnotes: тексты внутри стиха; метки без текста и мусор пропускаются', () => {
    expect(embeddedFootnotes('А<f>[1]</f> Б<f>[2] Букв. <i>слово</i><S>77</S></f>')).toEqual([{ marker: '[2]', text: 'Букв. <i>слово</i>' }]);
    expect(embeddedFootnotes('<f>Или: так</f>')).toEqual([{ marker: '*', text: 'Или: так' }]);
    expect(embeddedFootnotes('<f>[1] без конца')).toEqual([]);
    expect(embeddedFootnotes(undefined)).toEqual([]);
  });
});

describe('таблицы заметок в модуле', () => {
  it('pickNoteSchema: подбирает колонки, без обязательных — null', () => {
    expect(pickNoteSchema(['Book_Number', 'chapter', 'verse', 'marker', 'text'])).toMatchObject({ book: 'Book_Number', chapter: 'chapter', verse: 'verse', text: 'text', marker: 'marker' });
    expect(pickNoteSchema(['book', 'chapter', 'verse', 'note'])).toMatchObject({ text: 'note', marker: null });
    expect(pickNoteSchema(['a', 'b'])).toBeNull();
    expect(pickNoteSchema(null)).toBeNull();
    expect(noteSQL('notes', pickNoteSchema(['book', 'chapter', 'verse', 'note']))).toContain('FROM "notes"');
  });
  it('byMarker: по метке; без метки — записи без метки; пустые тексты отбрасываются', () => {
    const l = [{ marker: '[1]', text: 'один' }, { marker: '[2]', text: 'два' }, { marker: '', text: 'общая' }, { marker: '[3]', text: '  ' }];
    expect(byMarker(l, '1').map((x) => x.text)).toEqual(['один']);
    expect(byMarker(l, '[9]').map((x) => x.text)).toEqual(['общая']);
    expect(byMarker(null, '1')).toEqual([]);
  });
  it('модуль перевода с таблицей footnotes и commentaries внутри: notes() отдаёт текст к стиху', async () => {
    const m = await openModule(await db(
      'CREATE TABLE info (name TEXT, value TEXT); CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);' +
      "INSERT INTO verses VALUES (470,23,1,'Тогда<f>[146]</f>'); CREATE TABLE footnotes (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, marker TEXT, text TEXT);" +
      "INSERT INTO footnotes VALUES (470,23,1,'[146]','Букв.: «сказал»'),(470,23,2,'[147]','другой стих');" +
      'CREATE TABLE commentaries (book_number NUMERIC, chapter_number_from NUMERIC, verse_number_from NUMERIC, chapter_number_to NUMERIC, verse_number_to NUMERIC, marker TEXT, text TEXT);' +
      "INSERT INTO commentaries VALUES (470,23,1,23,3,NULL,'О фарисеях');"), 'NRT.SQLite3');
    expect(m.type).toBe('bible');
    expect(m.notes('MAT', 23, 1).map((x) => [x.marker, x.text])).toEqual([['[146]', 'Букв.: «сказал»'], ['', 'О фарисеях']]);
    expect(m.notes('MAT', 23, 3).map((x) => x.text)).toEqual(['О фарисеях']);
    expect(m.notes('MAT', 24, 1)).toEqual([]);
    m.close();
  });
  it('модуль без таблиц заметок: notes() пуст; таблица notes с чужой схемой — пропускается', async () => {
    const a = await openModule(await db('CREATE TABLE info (name TEXT, value TEXT); CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);'), 'A.SQLite3');
    expect(a.notes('GEN', 1, 1)).toEqual([]);
    a.close();
    const b = await openModule(await db('CREATE TABLE info (name TEXT, value TEXT); CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT); CREATE TABLE notes (x TEXT, y TEXT);'), 'B.SQLite3');
    expect(b.notes('GEN', 1, 1)).toEqual([]);
    b.close();
  });
});

describe('порядок поиска содержимого сноски', () => {
  const src = (e, o, x) => ({ embedded: () => e, own: () => o, external: () => x });
  it('внутри стиха → таблицы модуля → внешний модуль → ничего', () => {
    const E = [{ marker: '[1]', text: 'в стихе' }], O = [{ marker: '[1]', text: 'в модуле' }], X = [{ marker: '[1]', text: 'внешний' }];
    expect(findFootnote('[1]', src(E, O, X))).toMatchObject({ source: 'embedded', items: E });
    expect(findFootnote('[1]', src([], O, X))).toMatchObject({ source: 'own', items: O });
    expect(findFootnote('[1]', src([], [], X))).toMatchObject({ source: 'external', items: X });
    expect(findFootnote('[1]', src([], [], []))).toEqual({ source: null, items: [] });
    expect(findFootnote('[2]', src(E, O, [{ marker: '[2]', text: 'два' }]))).toMatchObject({ source: 'external' }); // чужая метка пропускается
  });
  it('следующие источники не вызываются, если нашлось раньше; ошибка источника не роняет поиск и попадает в журнал', () => {
    let called = 0;
    const warns = [];
    const r = findFootnote('[1]', { embedded: () => [{ marker: '[1]', text: 'есть' }], own: () => { called++; return []; } });
    expect(r.source).toBe('embedded');
    expect(called).toBe(0);
    const r2 = findFootnote('[1]', { embedded: () => { throw new Error('плохая разметка'); }, own: () => { throw new Error('нет таблицы'); }, external: () => [{ marker: '', text: 'внешняя' }] }, (n, e) => warns.push(n + ':' + e.message));
    expect(r2).toMatchObject({ source: 'external' });
    expect(warns).toEqual(['embedded:плохая разметка', 'own:нет таблицы']);
  });
});
