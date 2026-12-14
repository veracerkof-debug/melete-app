// Библия: переход по ссылке, нумерация Псалмов, параллельные строки, закладки (14.12.2026) — чистые функции
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseRef, findBook, nameClashes, numberingFor, mapRef, mapChapter, pairRows, chaptersFor, psRuToEn, psEnToRu, psRuToEnCh, psEnToRuCh, titleShift, EN_PS, refLabel } from '../src/core/bibleref.js';
import { numberingTable } from '../src/core/mybible-ref.js';
import { putMark, removeMark, markOf, sortMarks, normMark, COLORS, NOTE_MAX } from '../src/core/biblemarks.js';
import { BOOKS } from '../src/core/bible.js';
import { createBible } from '../src/core/reading.js';

const R = (s) => { const r = parseRef(s); return r && [r.code, r.ch, r.v1, r.v2, r.numbering]; };

describe('ссылка: разбор', () => {
  it('русские названия и сокращения', () => {
    expect(R('Ин 3:16')).toEqual(['JOH', 3, 16, 0, 'ru']);
    expect(R('Иоанна 3:16-18')).toEqual(['JOH', 3, 16, 18, 'ru']);
    expect(R('От Иоанна 3:16–18')).toEqual(['JOH', 3, 16, 18, 'ru']);
    expect(R('Евангелие от Иоанна 1:1')).toEqual(['JOH', 1, 1, 0, 'ru']);
    expect(R('Пс 22')).toEqual(['PSA', 22, 0, 0, 'ru']);
    expect(R('Псалом 50:3')).toEqual(['PSA', 50, 3, 0, 'ru']);
    expect(R('Псалтирь 118:105')).toEqual(['PSA', 118, 105, 0, 'ru']);
    expect(R('Быт 1:1')).toEqual(['GEN', 1, 1, 0, 'ru']);
    expect(R('бытие 1:1')).toEqual(['GEN', 1, 1, 0, 'ru']);
    expect(R('Мф 5:3')).toEqual(['MAT', 5, 3, 0, 'ru']);
    expect(R('Мт 5:3')).toEqual(['MAT', 5, 3, 0, 'ru']);
    expect(R('Деян 2:38')).toEqual(['ACT', 2, 38, 0, 'ru']);
    expect(R('Деяния апостолов 2:1')).toEqual(['ACT', 2, 1, 0, 'ru']);
    expect(R('Послание к Римлянам 8:28')).toEqual(['ROM', 8, 28, 0, 'ru']);
    expect(R('Флп 4:13')).toEqual(['PHI', 4, 13, 0, 'ru']);
    expect(R('Фил 4:13')).toEqual(['PHI', 4, 13, 0, 'ru']);
    expect(R('Флм 1:6')).toEqual(['PHM', 1, 6, 0, 'ru']);
    expect(R('Откр 22:21')).toEqual(['REV', 22, 21, 0, 'ru']);
    expect(R('Песнь песней 2:1')).toEqual(['SOL', 2, 1, 0, 'ru']);
    expect(R('Плач Иеремии 3:23')).toEqual(['LAM', 3, 23, 0, 'ru']);
    expect(R('Иисус Навин 1:9')).toEqual(['JOS', 1, 9, 0, 'ru']);
    expect(R('Ёккл 1:1')).toEqual(['ECC', 1, 1, 0, 'ru']); // ё = е
    expect(R('Абв 1:1')).toBeNull(); // такой книги нет
  });
  it('номер книги: «1 Кор», «1Кор», «1-е Коринфянам», Царства по-синодальному', () => {
    expect(R('1 Кор 13:4-7')).toEqual(['1CO', 13, 4, 7, 'ru']);
    expect(R('1Кор 13')).toEqual(['1CO', 13, 0, 0, 'ru']);
    expect(R('1-е Коринфянам 13:4')).toEqual(['1CO', 13, 4, 0, 'ru']);
    expect(R('2 Тим 3:16')).toEqual(['2TI', 3, 16, 0, 'ru']);
    expect(R('1Ин 4:8')).toEqual(['1JO', 4, 8, 0, 'ru']);
    expect(R('1 Иоанна 4:8')).toEqual(['1JO', 4, 8, 0, 'ru']);
    expect(R('3 Царств 18:1')).toEqual(['1KI', 18, 1, 0, 'ru']);
    expect(R('1 Царств 17:45')).toEqual(['1SA', 17, 45, 0, 'ru']);
    expect(R('1 Пар 16:34')).toEqual(['1CH', 16, 34, 0, 'ru']);
  });
  it('английские: Jn, Psalm, I John, 1st John, 2Thess, точка между главой и стихом', () => {
    expect(R('Jn 3:16')).toEqual(['JOH', 3, 16, 0, 'en']);
    expect(R('John 3:16')).toEqual(['JOH', 3, 16, 0, 'en']);
    expect(R('Jn 3.16')).toEqual(['JOH', 3, 16, 0, 'en']);
    expect(R('Psalm 23')).toEqual(['PSA', 23, 0, 0, 'en']);
    expect(R('Psalms 119:105')).toEqual(['PSA', 119, 105, 0, 'en']);
    expect(R('Ps. 23:1')).toEqual(['PSA', 23, 1, 0, 'en']);
    expect(R('ps 51:1')).toEqual(['PSA', 51, 1, 0, 'en']);
    expect(R('I John 4:8')).toEqual(['1JO', 4, 8, 0, 'en']);
    expect(R('1st John 4:8')).toEqual(['1JO', 4, 8, 0, 'en']);
    expect(R('2Thess 3:10')).toEqual(['2TH', 3, 10, 0, 'en']);
    expect(R('2 Th 3:10')).toEqual(['2TH', 3, 10, 0, 'en']);
    expect(R('1 Kings 18:1')).toEqual(['1KI', 18, 1, 0, 'en']);
    expect(R('2 Samuel 7:12')).toEqual(['2SA', 7, 12, 0, 'en']);
    expect(R('Song of Songs 2:1')).toEqual(['SOL', 2, 1, 0, 'en']);
    expect(R('Rev 22:21')).toEqual(['REV', 22, 21, 0, 'en']);
    expect(R('Is 53:5')).toEqual(['ISA', 53, 5, 0, 'en']);
    expect(R('Phlm 4')).toEqual(['PHM', 1, 4, 0, 'en']);
    expect(R('The Gospel of John 1:1')).toEqual(['JOH', 1, 1, 0, 'en']);
  });
  it('узбекские: Zabur, Yuhanno, Qoʻshiqlar qoʻshigʻi; нумерация синодальная', () => {
    expect(R('Zabur 22')).toEqual(['PSA', 22, 0, 0, 'ru']);
    expect(R('Zabur 89:12')).toEqual(['PSA', 89, 12, 0, 'ru']);
    expect(R('Yuhanno 3:16')).toEqual(['JOH', 3, 16, 0, 'ru']);
    expect(R('1 Yuhanno 4:8')).toEqual(['1JO', 4, 8, 0, 'ru']);
    expect(R('Qoʻshiqlar qoʻshigʻi 2:1')).toEqual(['SOL', 2, 1, 0, 'ru']);
    expect(R("Qo'shiqlar qo'shig'i 2:1")).toEqual(['SOL', 2, 1, 0, 'ru']);
    expect(R('Matto 5:3')).toEqual(['MAT', 5, 3, 0, 'ru']);
    expect(R('Luqo 15:25')).toEqual(['LUK', 15, 25, 0, 'ru']);
    expect(R('1 Korinfliklar 13:4')).toEqual(['1CO', 13, 4, 0, 'ru']);
    expect(R('Vahiy 14:2')).toEqual(['REV', 14, 2, 0, 'ru']);
    expect(R('Ibtido 1:1')).toEqual(['GEN', 1, 1, 0, 'ru']);
    expect(parseRef('Zabur 22').lang).toBe('uz');
  });
  it('книга из одной главы: одно число — стих', () => {
    expect(R('Иуд 3')).toEqual(['JUD', 1, 3, 0, 'ru']);
    expect(R('Jude 3')).toEqual(['JUD', 1, 3, 0, 'en']);
    expect(R('3 Ин 4')).toEqual(['3JO', 1, 4, 0, 'ru']);
    expect(R('Авд 1:3')).toEqual(['OBA', 1, 3, 0, 'ru']);
    expect(R('Иуд 1')).toEqual(['JUD', 1, 0, 0, 'ru']);
  });
  it('диапазон глав, лишние пробелы, неразрывный пробел, тире', () => {
    expect(parseRef('Быт 1-3')).toMatchObject({ code: 'GEN', ch: 1, ch2: 3, v1: 0 });
    expect(R('  Ин   3 : 16 — 18 ')).toEqual(['JOH', 3, 16, 18, 'ru']);
    expect(R('Ин 3:16')).toEqual(['JOH', 3, 16, 0, 'ru']);
    expect(R('Ин 3:18-16')).toEqual(['JOH', 3, 18, 0, 'ru']); // обратный диапазон — только первый стих
  });
  it('не ссылка: слово, номер Стронга, глава вне книги, неоднозначное начало', () => {
    ['Иов', 'любовь', 'G976', 'H7225', '976', '', 'Пс 151', 'Ин 22:1', 'Ио 1:1', 'Ин 3:0', 'abc 1:1', 'так возлюбил Бог мир'].forEach((s) => expect(parseRef(s), s).toBeNull());
  });
  it('однозначное начало названия подходит, неоднозначное — нет', () => {
    expect(findBook(0, 'Второзак')).toMatchObject({ code: 'DEU' });
    expect(findBook(0, 'Revel')).toMatchObject({ code: 'REV' });
    expect(findBook(0, 'Ио')).toBeNull();
  });
  it('в таблице названий нет ключа, ведущего к двум книгам', () => {
    expect(nameClashes()).toEqual([]);
  });
  it('подпись ссылки', () => {
    expect(refLabel('Ин', parseRef('Ин 3:16-18'))).toBe('Ин 3:16–18');
    expect(refLabel('Пс', parseRef('Пс 22'))).toBe('Пс 22');
    expect(refLabel('Быт', parseRef('Быт 1-3'))).toBe('Быт 1–3');
  });
});

describe('нумерация Псалмов', () => {
  it('нумерация перевода: из модуля или по языку', () => {
    expect(numberingFor({ numbering: 'ru', lang: 'en' })).toBe('ru');
    expect(numberingFor({ numbering: 'en', lang: 'ru' })).toBe('en');
    expect(numberingFor({ numbering: '', lang: 'ru' })).toBe('ru');
    expect(numberingFor({ lang: 'uz' })).toBe('ru');
    expect(numberingFor({ lang: 'uk-UA' })).toBe('ru');
    expect(numberingFor({ lang: 'en' })).toBe('en');
    expect(numberingFor({ lang: 'Original' })).toBe('en');
    expect(numberingFor({})).toBe('en');
  });
  it('главы: Пс 22 = Ps 23, разделённые псалмы', () => {
    expect(psRuToEnCh(22)).toBe(23);
    expect(psEnToRuCh(23)).toBe(22);
    expect([1, 8, 9, 10, 112, 113, 114, 115, 116, 145, 146, 147, 148, 150].map(psRuToEnCh)).toEqual([1, 8, 9, 11, 113, 114, 116, 116, 117, 146, 147, 147, 148, 150]);
    expect([9, 10, 11, 113, 114, 115, 116, 117, 146, 147, 148].map(psEnToRuCh)).toEqual([9, 9, 10, 112, 113, 113, 114, 116, 145, 146, 148]);
  });
  it('стихи: надписание — отдельный стих в синодальном (Пс 50:3 = Ps 51:1, Пс 3:2 = Ps 3:1)', () => {
    expect(psRuToEn(50, 3)).toEqual({ ch: 51, v: 1 });
    expect(psRuToEn(50, 1)).toBeNull(); // надписание — пары нет
    expect(psRuToEn(50, 2)).toBeNull();
    expect(psEnToRu(51, 1)).toEqual({ ch: 50, v: 3 });
    expect(psRuToEn(3, 2)).toEqual({ ch: 3, v: 1 });
    expect(psEnToRu(3, 8)).toEqual({ ch: 3, v: 9 });
    expect(psRuToEn(22, 1)).toEqual({ ch: 23, v: 1 }); // надписание слито с первым стихом
    expect(psEnToRu(23, 6)).toEqual({ ch: 22, v: 6 });
    expect(psEnToRu(119, 105)).toEqual({ ch: 118, v: 105 });
  });
  it('разделённые: Пс 9 = Ps 9–10, Пс 113 = Ps 114–115, Пс 114–115 = Ps 116, Пс 146–147 = Ps 147', () => {
    expect(psRuToEn(9, 2)).toEqual({ ch: 9, v: 1 });
    expect(psRuToEn(9, 21)).toEqual({ ch: 9, v: 20 });
    expect(psRuToEn(9, 22)).toEqual({ ch: 10, v: 1 });
    expect(psRuToEn(9, 39)).toEqual({ ch: 10, v: 18 });
    expect(psEnToRu(10, 1)).toEqual({ ch: 9, v: 22 });
    expect(psRuToEn(113, 9)).toEqual({ ch: 115, v: 1 });
    expect(psEnToRu(115, 18)).toEqual({ ch: 113, v: 26 });
    expect(psRuToEn(115, 1)).toEqual({ ch: 116, v: 10 });
    expect(psEnToRu(116, 10)).toEqual({ ch: 115, v: 1 });
    expect(psEnToRu(116, 9)).toEqual({ ch: 114, v: 9 });
    expect(psRuToEn(147, 1)).toEqual({ ch: 147, v: 12 });
    expect(psEnToRu(147, 11)).toEqual({ ch: 146, v: 11 });
  });
  it('туда и обратно — то же место (все стихи по западному счёту)', () => {
    for (let ch = 1; ch <= 150; ch++) for (let v = 1; v <= EN_PS[ch - 1]; v++) {
      const ru = psEnToRu(ch, v), back = psRuToEn(ru.ch, ru.v);
      expect(back, ch + ':' + v).toEqual({ ch, v });
    }
  });
  it('число стихов по западному счёту: 150 псалмов, 2461 стих', () => {
    expect(EN_PS.length).toBe(150);
    expect(EN_PS.reduce((a, b) => a + b, 0)).toBe(2461);
  });
  it('сдвиг надписаний сходится с числом стихов встроенного Синодального (кроме Пс 12 = Ps 13 и слитого Пс 141 = Ps 142)', () => {
    const syn = JSON.parse(readFileSync('public/bible/synodal/PSA.json', 'utf8')).map((c) => c.length);
    const odd = [];
    for (let en = 1; en <= 150; en++) {
      if ([9, 10, 114, 115, 116, 147].includes(en)) continue;
      const ru = psEnToRuCh(en);
      if (syn[ru - 1] - EN_PS[en - 1] !== titleShift(en)) odd.push(en);
    }
    expect(odd).toEqual([13, 142]);
    // с числом стихов сдвиг уточняется: надписание слито с первым стихом — сдвига нет; у Ps 13 (стихи слиты в конце) — остаётся
    expect(titleShift(142, syn[140], 7)).toBe(0);
    expect(titleShift(142, 8, 7)).toBe(1);
    expect(titleShift(13, 6, 6)).toBe(1);
    expect(psRuToEn(141, 1, { ru: 7, en: 7 })).toEqual({ ch: 142, v: 1 });
  });
  it('mapRef: та же нумерация и другие книги — то же место; Псалмы — по правилу', () => {
    expect(mapRef('ru', 'ru', 'PSA', 22, 1)).toEqual({ ch: 22, v: 1 });
    expect(mapRef('', 'en', 'PSA', 22, 1)).toEqual({ ch: 22, v: 1 });
    expect(mapRef('ru', 'en', 'JOH', 3, 16)).toEqual({ ch: 3, v: 16 });
    expect(mapRef('en', 'ru', 'PSA', 23, 1)).toEqual({ ch: 22, v: 1 });
    expect(mapRef('ru', 'en', 'PSA', 50, 3)).toEqual({ ch: 51, v: 1 });
  });
  it('mapRef: справочная таблица MyBible важнее встроенного правила (и для других книг)', () => {
    const tbl = numberingTable([
      { book_number: 230, direction: 'E2R', chapter: 22, verse: 2, source_chapter: 23, source_verse: 1 },
      { book_number: 460, direction: 'E2R', chapter: 3, verse: 19, source_chapter: 4, source_verse: 1 },
      { book_number: 460, direction: 'R2E', chapter: 4, verse: 1, source_chapter: 3, source_verse: 19 },
    ]);
    expect(mapRef('en', 'ru', 'PSA', 23, 1, { table: tbl })).toEqual({ ch: 22, v: 2 });
    expect(mapRef('en', 'ru', 'MAL', 4, 1, { table: tbl })).toEqual({ ch: 3, v: 19 });
    expect(mapRef('ru', 'en', 'MAL', 3, 19, { table: tbl })).toEqual({ ch: 4, v: 1 });
    expect(mapRef('ru', 'en', 'PSA', 50, 3, { table: tbl })).toEqual({ ch: 51, v: 1 }); // R2E для Псалмов в таблице нет — встроенное
  });
  it('начало главы: Ps 10 → Пс 9:22, Пс 115 → Ps 116:10, обычные — без стиха', () => {
    expect(mapChapter('en', 'ru', 'PSA', 10)).toEqual({ ch: 9, v: 22 });
    expect(mapChapter('en', 'ru', 'PSA', 115)).toEqual({ ch: 113, v: 9 });
    expect(mapChapter('en', 'ru', 'PSA', 116)).toEqual({ ch: 114, v: 0 });
    expect(mapChapter('en', 'ru', 'PSA', 23)).toEqual({ ch: 22, v: 0 });
    expect(mapChapter('en', 'ru', 'PSA', 51)).toEqual({ ch: 50, v: 0 });
    expect(mapChapter('ru', 'en', 'PSA', 115)).toEqual({ ch: 116, v: 10 });
    expect(mapChapter('ru', 'en', 'PSA', 147)).toEqual({ ch: 147, v: 12 });
    expect(mapChapter('ru', 'en', 'PSA', 9)).toEqual({ ch: 9, v: 0 });
    expect(mapChapter('ru', 'en', 'PSA', 22)).toEqual({ ch: 23, v: 0 });
    expect(mapChapter('ru', 'ru', 'PSA', 22)).toEqual({ ch: 22, v: 0 });
    expect(mapChapter('ru', 'en', 'JOH', 3)).toEqual({ ch: 3, v: 0 });
  });
});

describe('параллельное чтение: строки', () => {
  const lay = (rows) => rows.map((r) => r.v + '=' + r.b.map((x) => x.ch + ':' + x.v).join(','));
  it('одна нумерация: стих к стиху, лишние стихи второго — к последней строке', () => {
    const id = (v) => ({ ch: 3, v }), back = (c, v) => ({ ch: c, v });
    expect(lay(pairRows(3, 3, id, back, { 3: 4 }))).toEqual(['1=3:1', '2=3:2', '3=3:3,3:4']);
  });
  it('Пс 50 (синодальный) ↔ Ps 51: надписания без пары', () => {
    const ab = (v) => mapRef('ru', 'en', 'PSA', 50, v), ba = (c, v) => mapRef('en', 'ru', 'PSA', c, v);
    expect(chaptersFor(50, 21, ab)).toEqual([51]);
    const rows = pairRows(50, 21, ab, ba, { 51: 19 });
    expect(lay(rows).slice(0, 4)).toEqual(['1=', '2=', '3=51:1', '4=51:2']);
    expect(lay(rows).at(-1)).toBe('21=51:19');
  });
  it('Ps 23 (английский) ↔ Пс 22: стих к стиху', () => {
    const ab = (v) => mapRef('en', 'ru', 'PSA', 23, v), ba = (c, v) => mapRef('ru', 'en', 'PSA', c, v);
    expect(chaptersFor(23, 6, ab)).toEqual([22]);
    expect(lay(pairRows(23, 6, ab, ba, { 22: 6 }))).toEqual(['1=22:1', '2=22:2', '3=22:3', '4=22:4', '5=22:5', '6=22:6']);
  });
  it('Пс 9 → Ps 9 и 10 (две главы второго перевода)', () => {
    const ab = (v) => mapRef('ru', 'en', 'PSA', 9, v), ba = (c, v) => mapRef('en', 'ru', 'PSA', c, v);
    expect(chaptersFor(9, 39, ab)).toEqual([9, 10]);
    const rows = pairRows(9, 39, ab, ba, { 9: 20, 10: 18 });
    expect(lay(rows).slice(0, 2)).toEqual(['1=', '2=9:1']);
    expect(lay(rows)[21]).toBe('22=10:1');
    expect(lay(rows).at(-1)).toBe('39=10:18');
  });
  it('Пс 114 → только Ps 116:1–9 (стихи 10–19 — это Пс 115)', () => {
    const ab = (v) => mapRef('ru', 'en', 'PSA', 114, v), ba = (c, v) => mapRef('en', 'ru', 'PSA', c, v);
    const rows = pairRows(114, 9, ab, ba, { 116: 19 });
    expect(rows.flatMap((r) => r.b).length).toBe(9);
    expect(lay(rows).at(-1)).toBe('9=116:9');
  });
  it('Пс 12 ↔ Ps 13: последний стих второго (13:6) пристраивается к последней строке', () => {
    const ab = (v) => mapRef('ru', 'en', 'PSA', 12, v), ba = (c, v) => mapRef('en', 'ru', 'PSA', c, v);
    expect(lay(pairRows(12, 6, ab, ba, { 13: 6 }))).toEqual(['1=', '2=13:1', '3=13:2', '4=13:3', '5=13:4', '6=13:5,13:6']);
  });
  it('номера стихов основного списком (у модуля бывают пропуски)', () => {
    const id = (v) => ({ ch: 1, v }), back = (c, v) => ({ ch: c, v });
    expect(lay(pairRows(1, [1, 2, 4], id, back, { 1: 4 }))).toEqual(['1=1:1', '2=1:2,1:3', '4=1:4']);
  });
});

describe('закладки', () => {
  it('добавить, изменить то же место, убрать', () => {
    let l = putMark([], { code: 'JOH', ch: 3, v: 16, c: 'green', note: '  Любовь  ', t: 'Ибо так возлюбил Бог мир' }, 1000);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ code: 'JOH', ch: 3, v: 16, c: 'green', note: 'Любовь', at: 1000 });
    const id = l[0].id;
    l = putMark(l, { code: 'JOH', ch: 3, v: 16, c: 'blue' }, 2000);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id, c: 'blue', note: 'Любовь', at: 1000 }); // время — первое, заметка сохранилась
    l = putMark(l, { code: 'PSA', ch: 22, v: 1 }, 3000);
    expect(l).toHaveLength(2);
    expect(markOf(l, 'PSA', 22, 1).c).toBe(COLORS[0]); // цвет по умолчанию
    l = removeMark(l, id);
    expect(l.map((m) => m.code)).toEqual(['PSA']);
  });
  it('негодное не сохраняется; заметка ограничена; неизвестный цвет — первый', () => {
    expect(putMark([], { code: 'XXX', ch: 1, v: 1 })).toEqual([]);
    expect(putMark([], { code: 'JUD', ch: 2, v: 1 })).toEqual([]);
    expect(putMark([], { code: 'JOH', ch: 3, v: 0 })).toEqual([]);
    const m = normMark({ code: 'JOH', ch: 3, v: 16, c: 'orange', note: 'а'.repeat(500) });
    expect(m.c).toBe(COLORS[0]);
    expect(m.note.length).toBe(NOTE_MAX);
  });
  it('порядок: новые первыми или по книгам', () => {
    let l = putMark([], { code: 'REV', ch: 1, v: 1 }, 1);
    l = putMark(l, { code: 'GEN', ch: 1, v: 1 }, 3);
    l = putMark(l, { code: 'PSA', ch: 22, v: 1 }, 2);
    expect(sortMarks(l).map((m) => m.at)).toEqual([3, 2, 1]);
    expect(sortMarks(l, 'recent').map((m) => m.at)).toEqual([3, 2, 1]);
    expect(sortMarks(l, 'book').map((m) => m.code)).toEqual(['GEN', 'PSA', 'REV']);
  });
  it('в общих данных (settings.bible.marks): reading.js', () => {
    const store = { state: { settings: {} }, changed: 0, settingsChanged() { this.changed++; }, persist() {} };
    const b = createBible(store);
    const m = b.putMark({ code: 'JOH', ch: 3, v: 16, c: 'pink' });
    expect(m).toMatchObject({ code: 'JOH', ch: 3, v: 16, c: 'pink' });
    expect(store.state.settings.bible.marks).toHaveLength(1);
    expect(b.marks()).toHaveLength(1);
    b.removeMark(m.id);
    expect(b.marks()).toEqual([]);
    expect(store.changed).toBe(2);
  });
  it('синодальные сокращения всех 66 книг разбираются', () => {
    const bad = BOOKS.filter((bk) => { const r = parseRef(bk.abbr + ' 1'); return !r || r.code !== bk.code; }).map((bk) => bk.abbr);
    expect(bad).toEqual([]);
  });
});
