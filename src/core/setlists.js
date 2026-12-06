// Сет-листы: выбор песен, история, копирование — логика без DOM (слово автора 29.11.2026: «у меня куча сет-листов»).
// Сет-лист — событие календаря с песнями (ev.songs — порядок, ev.stage[songId] — настройки пункта), формат не меняется:
// от него зависят синхронизация, гости и ансамбль. Здесь только чистые функции над событиями; окна — screens/setlists.js.
import { liveEvents, newEvent, saveEvent } from './calendar.js';
import { itemOf, setItem, moveSong } from './stage.js';
import { keyLabel } from '../music/transpose.js';
import { DAY, dayStart } from './time.js';

// Песня без длительности в сет-листе — три с половиной минуты в среднем (на итоговую строку; не данные)
export const DEF_SEC = 210;
const TASK_KINDS = ['deadline', 'goal']; // дедлайн и цель — не сет-лист, даже если у них есть песня

const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
const taskKinds = (state) => {
  const k = ((state.settings || {}).cal || {}).kinds;
  return new Set(Array.isArray(k) ? k.filter((x) => x.task).map((x) => x.id) : TASK_KINDS);
};

/* ---------- выбор (список песен и библиотека в редакторе) ---------- */

// Выбрать все показанные / снять все показанные (если все уже выбраны); остальные выбранные не трогаются
export function toggleAll(sel, ids) {
  const on = ids.length > 0 && ids.every((id) => sel.has(id));
  ids.forEach((id) => (on ? sel.delete(id) : sel.add(id)));
  return sel;
}
// Инвертировать среди показанных
export function invertSel(sel, ids) { ids.forEach((id) => (sel.has(id) ? sel.delete(id) : sel.add(id))); return sel; }
// Диапазон ids между двумя песнями (включительно, в порядке показа)
export function rangeIds(ids, a, b) {
  const i = ids.indexOf(a), j = ids.indexOf(b);
  if (i < 0 || j < 0) return b && ids.includes(b) ? [b] : [];
  return ids.slice(Math.min(i, j), Math.max(i, j) + 1);
}
// Касание песни в режиме выбора: обычное — переключить; с Shift — диапазон от прошлой отмеченной (view.selAnchor)
export function pickClick(view, ids, id, shift) {
  const sel = view.sel;
  if (shift && view.selAnchor && ids.includes(view.selAnchor)) {
    const on = !sel.has(id);
    rangeIds(ids, view.selAnchor, id).forEach((x) => (on ? sel.add(x) : sel.delete(x)));
  } else if (sel.has(id)) sel.delete(id); else sel.add(id);
  view.selAnchor = id;
  return sel;
}

/* ---------- библиотека в редакторе ---------- */

// Фильтр песен для быстрого выбора: поиск (название, исполнитель, жанр), жанр, тональность, «на неделе» (песни ближайших событий)
export function filterSongs(songs, { q = '', genre = '', key = '', ids = null } = {}) {
  const n = norm(q);
  return songs.filter((s) => (!n || norm(s.title).includes(n) || norm(s.artist).includes(n) || norm(s.genre).includes(n)) &&
    (!genre || norm(s.genre) === norm(genre)) && (!key || String(s.key || '') === key) && (!ids || ids.has(s.id)))
    .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
}
export const genresOf = (songs) => [...new Set(songs.map((s) => String(s.genre || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
export const keysOfSongs = (songs) => [...new Set(songs.map((s) => String(s.key || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
// Песни событий ближайших days дней (кроме самого сет-листа exceptId) — для чипа «На неделе»
export function weekSongIds(state, now = Date.now(), days = 7, exceptId = '') {
  const kinds = taskKinds(state), out = new Set(), from = dayStart(now), to = from + (days + 1) * DAY;
  liveEvents(state).forEach((e) => { if (e.id !== exceptId && !kinds.has(e.kind) && e.start >= from && e.start < to) (e.songs || []).forEach((id) => out.add(id)); });
  return out;
}

/* ---------- состав сет-листа ---------- */

// Добавить песни в конец (уже есть — пропускается); → сколько добавлено
export function addSongs(ev, ids, exists = () => true) {
  const L = (ev.songs ||= []);
  let n = 0;
  (ids || []).forEach((id) => { if (!L.includes(id) && exists(id)) { L.push(id); n++; } });
  return n;
}
// Особый пункт (отрывок или заметка) в конец или после пункта after; → id
export function addExtra(ev, item, after = '') {
  const kind = item && item.kind === 'bible' ? 'bible' : 'note';
  const id = 'x' + (kind === 'bible' ? 'b' : 'n') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const L = (ev.songs ||= []), i = after ? L.indexOf(after) : -1;
  (ev.items ||= {})[id] = kind === 'bible' ? { kind, ref: String(item.ref || '').slice(0, 60), text: String(item.text || '') } : { kind, title: String(item.title || '').slice(0, 60), text: String(item.text || '').slice(0, 4000) };
  if (i >= 0) L.splice(i + 1, 0, id); else L.push(id);
  return id;
}
export function removeSong(ev, id) {
  ev.songs = (ev.songs || []).filter((x) => x !== id);
  if (ev.stage) delete ev.stage[id];
  if (ev.items) delete ev.items[id];
  return ev;
}
// Новый порядок (после перетаскивания): только песни сет-листа, пропавшие остаются в конце
export function reorder(ev, ids) {
  const cur = ev.songs || [], inSet = new Set(cur), seen = new Set();
  const next = (ids || []).filter((id) => inSet.has(id) && !seen.has(id) && seen.add(id));
  cur.forEach((id) => { if (!seen.has(id)) next.push(id); });
  ev.songs = next;
  return ev;
}
export { moveSong, setItem };

// Сдвиг тональности пункта на шаг (−6…+6, зажимается в setItem)
export function shiftItem(ev, song, d, files = []) {
  const it = itemOf(ev, song, files);
  setItem(ev, song.id, { tr: it.tr + d });
  return itemOf(ev, song, files);
}

// Итог: «N песен · ~M минут · тональности E G D» — длительность пункта (ev.stage[id].dur или запись минусовки), иначе DEF_SEC
export function summary(ev, songById, files = []) {
  const songs = (ev.songs || []).map((id) => songById(id)).filter(Boolean);
  let sec = 0, est = false;
  const keys = [];
  songs.forEach((s) => {
    const it = itemOf(ev, s, files);
    if (it.dur > 0) sec += it.dur; else { sec += DEF_SEC; est = true; }
    const k = it.key ? keyLabel(it.key) : '';
    if (k && !keys.includes(k)) keys.push(k);
  });
  return { n: songs.length, sec, minutes: Math.max(songs.length ? 1 : 0, Math.round(sec / 60)), est, keys };
}

/* ---------- история ---------- */

// Сет-листы с песнями (не дедлайны и цели): ближайшие впереди по порядку, затем прошедшие от свежих.
// q — поиск по названию, месту и по песням («где играли „Бог верный“»); возвращает { rows, months }
export function historyOf(state, { q = '', now = Date.now(), songById = () => null } = {}) {
  const kinds = taskKinds(state), edge = dayStart(now), n = norm(q);
  const rows = liveEvents(state).filter((e) => (e.songs || []).length && !kinds.has(e.kind)).map((e) => {
    const songs = (e.songs || []).map((id) => songById(id)).filter(Boolean);
    const hit = n ? songs.filter((s) => norm(s.title).includes(n) || norm(s.artist).includes(n)) : [];
    const own = n ? norm(e.title).includes(n) || norm(e.place).includes(n) : false;
    return { id: e.id, title: e.title || '', kind: e.kind, start: +e.start || 0, n: songs.length, songs, match: hit, ok: !n || own || hit.length > 0, past: (+e.start || 0) < edge };
  }).filter((r) => r.ok);
  const next = rows.filter((r) => !r.past).sort((a, b) => a.start - b.start), past = rows.filter((r) => r.past).sort((a, b) => b.start - a.start);
  const all = next.concat(past);
  return { rows: all, months: groupMonths(all) };
}
// Строки по месяцам, порядок строк сохраняется; месяц — { key: 'гггг-мм', ts: начало месяца, rows }
export function groupMonths(rows) {
  const out = [];
  rows.forEach((r) => {
    const d = new Date(r.start), key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    let g = out[out.length - 1];
    if (!g || g.key !== key) { g = { key, ts: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), rows: [] }; out.push(g); }
    g.rows.push(r);
  });
  return out;
}

// «Играли: N раз, последний раз — …»: прошедшие события с песней (дедлайны и цели не считаются; не статистика занятий)
export function playedStats(state, songId, now = Date.now()) {
  const kinds = taskKinds(state);
  const hits = liveEvents(state).filter((e) => !kinds.has(e.kind) && (e.songs || []).includes(songId) && (+e.start || 0) <= now);
  return { count: hits.length, last: hits.reduce((a, e) => Math.max(a, +e.start || 0), 0) || null };
}

/* ---------- копирование ---------- */

// Ближайшая дата после «сейчас» в тот же день недели и в то же время (по умолчанию для «Копировать на новую дату»)
export function nextSameWeekday(start, now = Date.now()) {
  const d = new Date(start || now);
  let guard = 0;
  while ((d.getTime() <= now || d.getTime() === start) && guard++ < 600) d.setDate(d.getDate() + 7);
  return d.getTime();
}

// Копия сет-листа на новую дату: тот же состав, порядок и настройки пунктов; прошлое не меняется.
// template — «как шаблон»: без названия и заметок (их пишут заново), порядок и настройки остаются.
// Возвращает новое событие (в хранилище не кладёт — saveEvent / copySetlist)
export function cloneSetlist(src, { start, template = false, now = Date.now() } = {}) {
  const at = start || nextSameWeekday(src.start, now), len = Math.max(0, (src.end || src.start) - src.start) || 3600000;
  const songs = (src.songs || []).slice(), stage = {};
  songs.forEach((id) => {
    const o = (src.stage || {})[id];
    if (o) { stage[id] = JSON.parse(JSON.stringify(o)); if (template) delete stage[id].note; }
  });
  return newEvent(at, now, {
    title: template ? '' : src.title || '', kind: src.kind || 'rehearsal', start: at, end: at + len, allDay: !!src.allDay,
    songs, stage, place: src.place || '', note: template ? '' : src.note || '', color: src.color || null, remind: src.remind ?? null,
    ...(src.metroSet ? { metroSet: true } : {}),
  });
}
export function copySetlist(store, srcId, opts = {}) {
  const src = liveEvents(store.state).find((e) => e.id === srcId);
  if (!src) return null;
  const ev = cloneSetlist(src, opts);
  saveEvent(store, ev);
  return ev;
}

// Сет-лист из рабочей сцены (без события): состав и настройки пунктов — в новое событие «Концерт»
export function eventFromWork(work, { now = Date.now(), title = '', start } = {}) {
  const songs = (work.songs || []).slice(), stage = {};
  songs.forEach((id) => { if ((work.stage || {})[id]) stage[id] = JSON.parse(JSON.stringify(work.stage[id])); });
  return newEvent(start || now, now, { title, kind: 'concert', songs, stage });
}
