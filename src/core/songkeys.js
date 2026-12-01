// Несколько тональностей у песни (слово автора 01.12.2026): для разных случаев нужны разные тональности.
// song.key — действующая (в ней показан текст: аккорды подстраиваются сами, см. notes/index.js: autoOf);
// song.keys — остальные сохранённые (по порядку). Выбор другой тональности меняет их местами, текст не трогается.
import { parseKey } from './songinfo.js';
export const KEYS_MAX = 8;

// Чистый список: допустимые названия, без повторов и без действующей
export function cleanKeys(list, main) {
  const out = [];
  for (const k of Array.isArray(list) ? list : []) if (typeof k === 'string' && parseKey(k) && k !== main && !out.includes(k)) out.push(k);
  return out.slice(0, KEYS_MAX - 1);
}
// Все тональности песни: действующая первой
export const allKeys = (s) => (s && s.key ? [s.key, ...cleanKeys(s.keys, s.key)] : s ? cleanKeys(s.keys, null) : []);
// Выбрать тональность: она становится действующей, прежняя уходит в список; k должна быть в списке или новой
export function pickKey(s, k) {
  if (!s || !parseKey(k) || k === s.key) return false;
  const rest = cleanKeys(s.keys, k);
  if (s.key && !rest.includes(s.key)) rest.unshift(s.key);
  s.key = k; s.keys = rest.slice(0, KEYS_MAX - 1);
  return true;
}
// Добавить в список (действующая не меняется)
export function addKey(s, k) {
  if (!s || !parseKey(k) || k === s.key || (s.keys || []).includes(k)) return false;
  s.keys = [...cleanKeys(s.keys, s.key), k].slice(0, KEYS_MAX - 1);
  return true;
}
// Убрать из списка (действующую убрать нельзя — выберите другую)
export function dropKey(s, k) {
  if (!s || !(s.keys || []).includes(k)) return false;
  s.keys = s.keys.filter((x) => x !== k);
  if (!s.keys.length) delete s.keys;
  return true;
}
// Для показа и помощника: все тональности песни одной строкой «G·Em·A» (действующая первой); пусто — тональности нет
export const keysText = (s, sep = '·') => allKeys(s).join(sep);
