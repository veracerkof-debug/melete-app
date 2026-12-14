// Закладки стихов Библии — чистые функции без DOM (14.12.2026). Хранятся в общих данных: settings.bible.marks
// (попадают в резервную копию и сливаются по id, как свои планы). Место — в синодальной нумерации (как отметки чтения):
// закладка из английского перевода в Псалтири пересчитывается (core/bibleref.js), поэтому она одна для всех переводов.
// Закладка: { id, code, ch, v, c (цвет), note (заметка, до 200 знаков), t (начало стиха — для списка), at (когда) }.
import { bookOf } from './bible.js';

export const COLORS = ['yellow', 'green', 'blue', 'pink', 'purple'];
export const NOTE_MAX = 200;
const SNIP = 90;

// Привести к правильному виду; негодное — null
export function normMark(m) {
  if (!m || !bookOf(m.code)) return null;
  const ch = Math.round(+m.ch), v = Math.round(+m.v);
  if (!(ch >= 1 && ch <= bookOf(m.code).chapters && v >= 1 && v <= 200)) return null;
  return {
    id: String(m.id || 'k' + m.code + ch + '_' + v),
    code: m.code, ch, v,
    c: COLORS.includes(m.c) ? m.c : COLORS[0],
    note: String(m.note || '').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX),
    t: String(m.t || '').replace(/\s+/g, ' ').trim().slice(0, SNIP),
    at: +m.at || 0,
  };
}
export const markOf = (list, code, ch, v) => (list || []).find((m) => m && m.code === code && m.ch === ch && m.v === v) || null;
// Добавить или изменить (то же место — та же закладка): → новый список
export function putMark(list, m, now = Date.now()) {
  const was = markOf(list, m.code, +m.ch, +m.v);
  const x = normMark({ ...(was || {}), ...m, id: was ? was.id : m.id || 'k' + now.toString(36) + Math.random().toString(36).slice(2, 5), at: was ? was.at || now : now });
  if (!x) return (list || []).slice();
  return was ? list.map((y) => (y === was ? x : y)) : [...(list || []), x];
}
export const removeMark = (list, id) => (list || []).filter((m) => m && m.id !== id);
// Закладки по порядку: 'recent' — новые первыми, 'book' — по порядку книг
export function sortMarks(list, by = 'recent') {
  const l = (list || []).map(normMark).filter(Boolean);
  return by === 'book' ? l.sort((a, b) => bookOf(a.code).i - bookOf(b.code).i || a.ch - b.ch || a.v - b.v) : l.sort((a, b) => b.at - a.at);
}
