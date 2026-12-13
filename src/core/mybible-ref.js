// Справочные модули и планы MyBible — чистые функции без DOM и базы (13.12.2026).
// ReferenceData: en_ru_numbering (сопоставление нумерации стихов английских и русских переводов; в основном Псалмы и пророки),
// book_names (названия книг на языках). *.plan: таблица reading_plan — чтение по дням. Номера книг — как в MyBible (10…730).
import { CODE_OF } from './mybible.js';
import { bookOf } from './bible.js';

// Нумерация. rows — [{ book_number, direction ('E2R'|'R2E'), chapter, verse, source_chapter, source_verse }].
// Строка: место source_* в исходной нумерации ↔ chapter:verse в нужной. Таблица разреженная: чего нет — то же число.
// 0:0 — в другой нумерации такого стиха нет.
export function numberingTable(rows) {
  const t = { E2R: new Map(), R2E: new Map() };
  (rows || []).forEach((r) => {
    const d = String(r.direction || '').toUpperCase(), m = t[d];
    if (!m) return;
    const k = +r.book_number + '|' + +r.source_chapter + ':' + +r.source_verse;
    if (!m.has(k)) m.set(k, [+r.chapter, +r.verse]);
  });
  return t;
}
// Место из нумерации «from» в нумерацию «to»: 'en' | 'ru'. Нет такого стиха — null
export function convertRef(table, from, to, code, ch, v) {
  if (!table || from === to) return { ch, v };
  const num = Object.keys(CODE_OF).find((k) => CODE_OF[k] === code);
  const m = table[from === 'en' ? 'E2R' : 'R2E'], hit = m && m.get(num + '|' + ch + ':' + v);
  if (!hit) return { ch, v };
  return hit[0] === 0 && hit[1] === 0 ? null : { ch: hit[0], v: hit[1] };
}
// Нумерация модуля по его info: russian_numbering = true → 'ru', иначе 'en'; не указано — '' (не пересчитывать)
export const numberingOf = (info) => (info && info.russian_numbering != null ? (String(info.russian_numbering).toLowerCase() === 'true' ? 'ru' : 'en') : '');

// Названия книг на языке: rows — [{ language, book_number, book_name }] → { код книги: [названия] }
export function bookNamesOf(rows, lang) {
  const out = {};
  (rows || []).forEach((r) => { if (String(r.language) === lang && CODE_OF[r.book_number]) (out[CODE_OF[r.book_number]] ??= []).push(String(r.book_name)); });
  return out;
}

// План чтения: rows — [{ day, evening, item, book_number, start_chapter, end_chapter, … }] → дни: массив массивов ключей
// глав «MAT.1» (утро, потом вечер; главы целиком — частичные отрывки округляются до глав, как везде в плане чтения).
// Книги вне 66 (второканонические) пропускаются; больше max дней — не берётся (защита от мусора)
export function planTable(rows, max = 1100) {
  const days = [];
  const list = (rows || []).filter((r) => r && CODE_OF[r.book_number] && +r.day >= 1 && +r.day <= max)
    .sort((a, b) => +a.day - +b.day || (+a.evening || 0) - (+b.evening || 0) || (+a.item || 0) - (+b.item || 0));
  list.forEach((r) => {
    const code = CODE_OF[r.book_number], b = bookOf(code), a = Math.max(1, +r.start_chapter || 1);
    let z = +r.end_chapter || a;
    if (z < a) z = a;
    z = Math.min(z, b.chapters);
    const d = (days[+r.day - 1] ??= []);
    for (let c = a; c <= z; c++) { const k = code + '.' + c; if (c <= b.chapters && !d.includes(k)) d.push(k); }
  });
  return Array.from({ length: days.length }, (_, i) => days[i] || []);
}
