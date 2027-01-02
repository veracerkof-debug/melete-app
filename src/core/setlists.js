// Сет-листы: выбор песен, история, копирование — логика без DOM (слово автора 29.11.2026: «у меня куча сет-листов»).
// Сет-лист — событие календаря с песнями (ev.songs — порядок, ev.stage[songId] — настройки пункта), формат не меняется:
// от него зависят синхронизация, гости и ансамбль. Здесь только чистые функции над событиями; окна — screens/setlists.js.
import { liveEvents, newEvent, saveEvent } from './calendar.js';
import { itemOf, setItem, moveSong, extraSong, keysLine } from './stage.js';
import { keyLabel } from '../music/transpose.js';
import { chordsIn, degreesIn } from '../music/lyrics.js';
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
// Переставить пункт сет-листа на новое место (с клавиатуры: стрелки у ручки); → true, если сдвинулся
export function moveItem(ev, id, d) {
  const L = ev.songs || [], i = L.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= L.length) return false;
  [L[i], L[j]] = [L[j], L[i]];
  return true;
}
// Вернуть пункт на место (смахнули «Убрать» и нажали «Отменить»): позиция, песня, её настройки и описание отрывка или заметки
export function restoreItem(ev, snap) {
  if (!snap || !snap.id) return false;
  const L = (ev.songs ||= []);
  if (L.includes(snap.id)) return false;
  L.splice(Math.max(0, Math.min(L.length, snap.at | 0)), 0, snap.id);
  if (snap.stage) (ev.stage ||= {})[snap.id] = snap.stage;
  if (snap.item) (ev.items ||= {})[snap.id] = snap.item;
  return true;
}
// Снимок пункта перед удалением (для restoreItem)
export function snapItem(ev, id) {
  const at = (ev.songs || []).indexOf(id);
  return { id, at, stage: ev.stage && ev.stage[id] ? JSON.parse(JSON.stringify(ev.stage[id])) : null, item: ev.items && ev.items[id] ? JSON.parse(JSON.stringify(ev.items[id])) : null };
}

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

/* ---------- цель по времени и итог составления (слово автора 13.12.2026) ---------- */

// Отрывок или заметка в итоге — минута, если своей длительности нет (как таймер на сцене)
export const EXTRA_SEC = 60;
// Цель по времени: нажатие по кругу 20 → 30 → 45 → 60 → без цели → 20 (минуты в ev.goalMin; нет поля — нет цели)
export const GOALS = [20, 30, 45, 60, 0];
export const goalOf = (ev) => { const g = Math.round(+(ev && ev.goalMin) || 0); return g > 0 ? Math.min(600, g) : 0; };
export const nextGoal = (cur) => { const i = GOALS.indexOf(Math.round(+cur || 0)); return GOALS[(i < 0 ? 0 : i + 1) % GOALS.length]; };
export function setGoal(ev, min) { const g = Math.round(+min || 0); if (g > 0) ev.goalMin = Math.min(600, g); else delete ev.goalMin; return ev; }
// Сколько осталось до цели: { diff — минут (отрицательное — больше цели), over }; цели нет — null
export const leftOf = (minutes, goal) => (goal > 0 ? { diff: goal - minutes, over: minutes > goal } : null);

// У песни нет аккордов: ни букв, ни ступеней в тексте (тональность при этом может быть задана руками)
export const hasChords = (song) => !!song && !!song.notes && (chordsIn(song.notes).length > 0 || degreesIn(song.notes).length > 0);

// Разбор сет-листа для экрана составления: по пунктам (песня или отрывок/заметка) — длительность, тональность, смена тональности
// относительно предыдущей ПЕСНИ («G → D»; отрывки между песнями не считаются), «нет аккордов»; итог — песни, доп. пункты, секунды, минуты.
// Не меняет события. songById(id) → песня | null
export function planOf(ev, songById, files = []) {
  const items = [];
  let n = 0, prevKey = '', sec = 0, extras = 0, bibles = 0, est = false;
  (ev.songs || []).forEach((id) => {
    const s = songById(id), x = s ? null : extraSong(ev, id);
    if (!s && !x) return;
    if (x) {
      const o = ((ev.stage || {})[id]) || {}, d = o.dur > 0 ? Math.round(o.dur) : EXTRA_SEC;
      extras++; if (x.extra === 'bible') bibles++;
      sec += d;
      items.push({ id, extra: x.extra, sec: d, key: '', pc: -1, from: '', noChords: false });
      return;
    }
    const it = itemOf(ev, s, files), key = it.key ? keyLabel(it.key) : '', d = it.dur > 0 ? it.dur : DEF_SEC;
    if (!(it.dur > 0)) est = true;
    n++; sec += d;
    items.push({ id, extra: '', sec: d, est: !(it.dur > 0), key, pc: it.key ? it.key.pc : -1, from: key && prevKey && prevKey !== key ? prevKey : '', guess: !!key && !s.key && !it.kpick, multi: it.keys.length > 1 ? keysLine(it) : '', noChords: !hasChords(s) });
    if (key) prevKey = key;
  });
  const goal = goalOf(ev), minutes = Math.max(items.length ? 1 : 0, Math.round(sec / 60));
  return { items, n, extras, bibles, sec, minutes, est, goal, left: leftOf(minutes, goal), noChords: items.filter((x) => x.noChords).map((x) => x.id) };
}

/* ---------- сет-лист словами (слово автора 02.01.2027: «это я в телегу буду кидать») ---------- */

const padEnd = (s, n) => s + ' '.repeat(Math.max(0, n - [...s].length));
// Строка по словам в колонку шириной w; слово длиннее колонки режется
function wrapTo(s, w) {
  const out = [''];
  String(s || '').split(/\s+/).filter(Boolean).forEach((word) => {
    let x = [...word];
    while (x.length > w) { if (out.at(-1)) out.push(''); out[out.length - 1] = x.slice(0, w).join(''); x = x.slice(w); out.push(''); }
    const last = out.at(-1), add = x.join('');
    if (!add) return;
    if ([...last].length + (last ? 1 : 0) + x.length <= w) out[out.length - 1] = last ? last + ' ' + add : add; else out.push(add);
  });
  return out.filter((l, i) => l || !i);
}
// cols — «столбиком»: моноширинный блок ``` (Telegram показывает его ровной таблицей), тональности — своей колонкой; длинные названия
// переносятся под себя. Иначе — обычный текст «1. Название — Am». when — дата строкой, noName — подпись сет-листа без названия.
export function setlistText(ev, songById, { files = [], when = '', noName = '', cols = false, width = 24 } = {}) {
  const rows = []; let n = 0;
  (ev.songs || []).forEach((id) => {
    const s = songById(id), x = s ? null : extraSong(ev, id);
    if (x) { rows.push({ extra: x.extra, title: x.title || '', text: x.extra === 'note' && x.notes !== x.title ? x.notes : '' }); return; }
    if (!s) return;
    const it = itemOf(ev, s, files);
    rows.push({ no: ++n, title: String(s.title || '').replace(/\s+/g, ' ').trim(), key: it.key ? keyLabel(it.key) : '' });
  });
  const head = [ev.title || noName, when].filter(Boolean), nw = String(n).length;
  if (!rows.length) return '';
  if (!cols) {
    // цифры в пропорциональном шрифте одной ширины, как и «цифровой» пробел: названия стоят ровно и при двузначных номерах
    const lines = rows.map((r) => (r.extra ? (r.extra === 'bible' ? '📖 ' : '✎ ') + [r.title, r.text].filter(Boolean).join(': ') : String(r.no).padStart(nw, '\u2007') + '. ' + r.title + (r.key ? ' — ' + r.key : '')));
    return [...head, ...(head.length ? [''] : []), ...lines].join('\n');
  }
  const w = Math.min(width, Math.max(...rows.filter((r) => !r.extra).map((r) => [...r.title].length), 1)), pad = ' '.repeat(nw + 2), out = [];
  rows.forEach((r) => {
    if (r.extra) { wrapTo([r.title, r.text].filter(Boolean).join(': '), w + 4).forEach((l, i) => out.push(pad + (i ? '  ' : '* ') + l)); return; }
    wrapTo(r.title, w).forEach((l, i) => out.push(((i ? pad : String(r.no).padStart(nw) + '. ') + (i || !r.key ? l : padEnd(l, w) + '  ' + r.key)).trimEnd()));
  });
  return [...head, '```', ...out.map((l) => l.replace(/`/g, "'")), '```'].join('\n');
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
// template — «как шаблон»: без названия, заметок и вложений к песням (места Писания и заметки — свои у каждого служения),
// порядок и настройки остаются. Отрывки и заметки-пункты между песнями (ev.items) копируются вместе с составом.
// Возвращает новое событие (в хранилище не кладёт — saveEvent / copySetlist)
export function cloneSetlist(src, { start, template = false, now = Date.now() } = {}) {
  const at = start || nextSameWeekday(src.start, now), len = Math.max(0, (src.end || src.start) - src.start) || 3600000;
  const songs = (src.songs || []).slice(), stage = {}, items = {};
  songs.forEach((id) => {
    const o = (src.stage || {})[id];
    if (o) { stage[id] = JSON.parse(JSON.stringify(o)); if (template) { delete stage[id].note; delete stage[id].att; } }
    const x = (src.items || {})[id];
    if (x) items[id] = JSON.parse(JSON.stringify(x));
  });
  return newEvent(at, now, {
    title: template ? '' : src.title || '', kind: src.kind || 'rehearsal', start: at, end: at + len, allDay: !!src.allDay,
    songs, stage, place: src.place || '', note: template ? '' : src.note || '', color: src.color || null, remind: src.remind ?? null,
    ...(Object.keys(items).length ? { items } : {}),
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
