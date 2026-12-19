// Вложения к песне в сет-листе (слово автора 14.12.2026: «места Писания и заметки — прикрепить к песне в сет-листе»).
// Живут в пункте песни ЭТОГО сет-листа, а не в самой песне: одна песня в разных служениях — разные места.
// Формат: ev.stage[songId].att = [{ id, kind:'bible', ref, text } | { id, kind:'note', title, text }] — необязательное поле;
// нет поля — вложений нет (старые сет-листы читаются как раньше). Отдельные пункты-вставки 'xb…'/'xn…' (ev.items) остаются как были.
// Текст места Писания — снимок из встроенной Библии (работает без сети), как у пункта 'xb'. Без DOM.
import { setItem } from './stage.js';

export const ATT_MAX = 12; // больше на одну песню не нужно и не помещается в полоску на сцене
const REF_MAX = 60, TITLE_MAX = 60, NOTE_MAX = 4000, PASS_MAX = 20000;
const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, n);
const newId = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Одно вложение в чистом виде (присланное из файла или с другого устройства) → объект | null
// fid — id, если своего нет (в списке — по месту: чтение без правки не меняет id)
export function cleanAtt(x, fid = '') {
  if (!x || typeof x !== 'object') return null;
  const id = /^[\w-]{1,24}$/.test(String(x.id || '')) ? String(x.id) : fid || newId();
  if (x.kind === 'bible') { const ref = str(x.ref, REF_MAX).trim(); return ref ? { id, kind: 'bible', ref, text: str(x.text, PASS_MAX) } : null; }
  if (x.kind === 'note') { const title = str(x.title, TITLE_MAX).trim(), text = str(x.text, NOTE_MAX); return { id, kind: 'note', title, text }; }
  return null;
}
// Список вложений (чистый; повторы id отброшены) — для чтения и для файла
export function cleanList(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map((x, i) => cleanAtt(x, 'i' + i)).filter((a) => a && !seen.has(a.id) && seen.add(a.id)).slice(0, ATT_MAX);
}
// Вложения песни songId в сет-листе ev (без копирования: правки — через функции ниже)
export const attOf = (ev, songId) => cleanList((((ev && ev.stage) || {})[songId] || {}).att);
export const attCount = (ev, songId) => attOf(ev, songId).length;
const put = (ev, songId, list) => setItem(ev, songId, { att: list.length ? list : null });

// Прикрепить место Писания ({ kind:'bible', ref, text }) или заметку ({ kind:'note', title, text }); → id | '' (не вышло)
export function addAtt(ev, songId, item) {
  const a = cleanAtt({ ...(item || {}), id: '' });
  const list = attOf(ev, songId);
  if (!a || list.length >= ATT_MAX) return '';
  list.push(a); put(ev, songId, list);
  return a.id;
}
// Поправить заметку (title, text); у места Писания текст — снимок, правится только заново выбранным местом
export function updAtt(ev, songId, id, patch = {}) {
  const list = attOf(ev, songId), i = list.findIndex((a) => a.id === id);
  if (i < 0) return false;
  const a = cleanAtt({ ...list[i], ...patch, id, kind: list[i].kind });
  if (!a) return false;
  list[i] = a; put(ev, songId, list);
  return true;
}
// Открепить; → { at, item } (для «Отменить») | null
export function removeAtt(ev, songId, id) {
  const list = attOf(ev, songId), at = list.findIndex((a) => a.id === id);
  if (at < 0) return null;
  const [item] = list.splice(at, 1);
  put(ev, songId, list);
  return { at, item };
}
// Вернуть открепленное на прежнее место
export function restoreAtt(ev, songId, snap) {
  if (!snap || !snap.item) return false;
  const list = attOf(ev, songId);
  if (list.some((a) => a.id === snap.item.id) || list.length >= ATT_MAX) return false;
  list.splice(Math.max(0, Math.min(list.length, snap.at | 0)), 0, cleanAtt(snap.item));
  put(ev, songId, list);
  return true;
}
// Подпись вложения: место — ссылка («Ин 3:16»), заметка — её заголовок или первая строка, иначе noteWord («Заметка»)
export function attLabel(a, noteWord = '') {
  if (!a) return '';
  if (a.kind === 'bible') return a.ref;
  const first = String(a.text || '').split('\n').find((l) => l.trim()) || '';
  return (a.title || first.trim().slice(0, 40) || noteWord);
}
// Полоска на сцене: «Ин 3:16 · Заметка» — не длиннее max знаков (остальное — «+N»)
export function attLine(list, noteWord = '', max = 48) {
  const L = cleanList(list), out = [];
  let len = 0;
  for (const a of L) {
    const s = attLabel(a, noteWord);
    if (out.length && len + s.length + 3 > max) { out.push('+' + (L.length - out.length)); break; }
    out.push(s.length > max ? s.slice(0, max - 1) + '…' : s); len += s.length + 3;
  }
  return out.join(' · ');
}

/* ---------- файл .melete и копии: вложения по песням сет-листа ---------- */

// Для файла: { ref песни: [вложения без id] } только у песен сет-листа, что уходят; пусто — null (поле не пишется)
export function attForShare(ev, songIds, refOf = (id) => id) {
  const out = {};
  (songIds || []).forEach((id) => { const L = attOf(ev, id); if (L.length) out[refOf(id)] = L.map(({ id: _x, ...a }) => a); });
  return Object.keys(out).length ? out : null;
}
// Из файла: att = { ref: [...] } (необязательное поле; нет — старый отправитель, вложения не трогаются).
// Есть поле — оно главное для песен этого сет-листа: у песни без записи в нём вложения снимаются (отправитель их убрал).
export function applyShareAtt(ev, att, localOf, songIds) {
  if (!att || typeof att !== 'object' || Array.isArray(att)) return 0;
  let n = 0;
  const got = new Map();
  Object.entries(att).forEach(([ref, list]) => { const id = localOf(ref); if (id) got.set(id, cleanList(list)); });
  (songIds || []).forEach((id) => {
    const L = got.get(id) || [];
    if (!L.length && !attCount(ev, id)) return;
    put(ev, id, L); n += L.length;
  });
  return n;
}
