// События календаря и сет-листы от нейросети (слово автора 29.11.2026: «ИИ не смог создать сет-лист»). Блок ```melete-event —
// массив правок: создать событие с песнями, поменять состав и порядок сет-листа, сдвинуть тональность или темп песни в сет-листе,
// перенести или убрать событие. Применяет человек (карточка предложения), всё обратимо (undo). Без DOM.
import { liveEvents, newEvent, saveEvent } from '../calendar.js';
import { setItem, TR_MAX } from '../stage.js';

let evSrc = () => [];
export const setEventsSource = (fn) => { evSrc = fn; }; // откуда карточка берёт названия событий (index.js)
export const EVENT_MAX = { ops: 12, songs: 40 };
const KINDS = ['rehearsal', 'lesson', 'concert', 'recording', 'deadline', 'goal'];
const dateRe = /^\d{4}-\d{2}-\d{2}$/, timeRe = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const idList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, EVENT_MAX.songs) : undefined);
const numMap = (v, lo, hi) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {};
  for (const [k, x] of Object.entries(v)) { const n = Math.round(+x); if (Number.isFinite(n) && n >= lo && n <= hi) o[k] = n; }
  return Object.keys(o).length ? o : undefined;
};
const startOf = (date, time) => { const [y, m, d] = date.split('-').map(Number), [h, mi] = (timeRe.test(time || '') ? time : '10:00').split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };

// Проверка одной правки модели → чистая правка или null
export function cleanEventOp(o) {
  if (!o || typeof o !== 'object') return null;
  const base = { songs: idList(o.songs), add: idList(o.add), remove: idList(o.remove), tr: numMap(o.tr, -TR_MAX, TR_MAX), bpm: numMap(o.bpm, 20, 400) };
  if (o.op === 'event') {
    if (!dateRe.test(o.date || '')) return null;
    return { op: 'event', title: str(o.title, 80), date: o.date, time: timeRe.test(o.time || '') ? o.time : '10:00', dur: Math.max(10, Math.min(600, Math.round(+o.dur) || 90)),
      kind: KINDS.includes(o.kind) ? o.kind : 'concert', place: str(o.place, 80), note: str(o.note, 300), ...base };
  }
  if (o.op === 'setlist') {
    if (typeof o.ref !== 'string') return null;
    return { op: 'setlist', ref: o.ref, ...base };
  }
  if (o.op === 'eventedit') {
    if (typeof o.ref !== 'string') return null;
    const r = { op: 'eventedit', ref: o.ref };
    if (o.title != null) r.title = str(o.title, 80);
    if (dateRe.test(o.date || '')) r.date = o.date;
    if (timeRe.test(o.time || '')) r.time = o.time;
    if (o.place != null) r.place = str(o.place, 80);
    if (o.note != null) r.note = str(o.note, 300);
    return Object.keys(r).length > 2 ? r : null;
  }
  if (o.op === 'eventdel') return typeof o.ref === 'string' ? { op: 'eventdel', ref: o.ref } : null;
  return null;
}

const snap = (ev) => JSON.parse(JSON.stringify(ev));
// Применить правки: { n, prev: [{ id, copy|null }] } — copy: состояние до (null — события не было)
export function applyEventOps(store, ops, now = Date.now()) {
  const state = store.state, live = new Set((state.songs || []).filter((s) => !s.deleted).map((s) => s.id)), prev = new Map(); let n = 0;
  const remember = (id, ev) => { if (!prev.has(id)) prev.set(id, ev ? snap(ev) : null); };
  const evOf = (id) => liveEvents(state).find((e) => e.id === id);
  const setList = (ev, o) => {
    let L = (ev.songs || []).slice();
    if (o.songs) L = o.songs.filter((id) => live.has(id));
    if (o.remove) L = L.filter((id) => !o.remove.includes(id));
    if (o.add) o.add.filter((id) => live.has(id) && !L.includes(id)).forEach((id) => L.push(id));
    ev.songs = [...new Set(L)];
    Object.keys(ev.stage || {}).forEach((id) => { if (!ev.songs.includes(id)) delete ev.stage[id]; });
    if (o.tr) for (const [id, v] of Object.entries(o.tr)) if (ev.songs.includes(id)) setItem(ev, id, { tr: v });
    if (o.bpm) for (const [id, v] of Object.entries(o.bpm)) if (ev.songs.includes(id)) setItem(ev, id, { bpm: v });
  };
  for (const o of ops) {
    if (o.op === 'event') {
      const start = startOf(o.date, o.time), ev = newEvent(start, now, { title: o.title, kind: o.kind, start, end: start + o.dur * 60000, place: o.place, note: o.note, songs: [], stage: {} });
      remember(ev.id, null); setList(ev, o); saveEvent(store, ev); n++;
    } else if (o.op === 'setlist') {
      const ev = evOf(o.ref); if (!ev) continue;
      remember(ev.id, ev); setList(ev, o); saveEvent(store, ev); n++;
    } else if (o.op === 'eventedit') {
      const ev = evOf(o.ref); if (!ev) continue;
      remember(ev.id, ev);
      if (o.title != null) ev.title = o.title;
      if (o.place != null) ev.place = o.place;
      if (o.note != null) ev.note = o.note;
      if (o.date || o.time) {
        const d0 = new Date(ev.start), date = o.date || [d0.getFullYear(), String(d0.getMonth() + 1).padStart(2, '0'), String(d0.getDate()).padStart(2, '0')].join('-');
        const time = o.time || String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0'), len = (ev.end || ev.start + 3600000) - ev.start;
        ev.start = startOf(date, time); ev.end = ev.start + len;
      }
      saveEvent(store, ev); n++;
    } else if (o.op === 'eventdel') {
      const ev = evOf(o.ref); if (!ev) continue;
      remember(ev.id, ev); ev.deleted = true; saveEvent(store, ev); n++;
    }
  }
  return { n, prev: [...prev].map(([id, copy]) => ({ id, copy })) };
}

// Вернуть как было: созданное — убрать, изменённое — прежнее состояние
export function undoEventOps(store, prev) {
  const list = store.state.events || (store.state.events = []);
  for (const { id, copy } of prev || []) {
    const i = list.findIndex((e) => e.id === id);
    if (!copy) { if (i >= 0) { list[i].deleted = true; list[i].updatedAt = store.now(); } continue; }
    if (i >= 0) list[i] = { ...copy, updatedAt: store.now() }; else list.push({ ...copy, updatedAt: store.now() });
  }
  store.save();
  return true;
}

const fmt = (ms) => { const d = new Date(ms); return d.toLocaleDateString('ru', { day: 'numeric', month: 'short' }) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// Строки для карточки предложения
export function describeEvents(ops, state) {
  state = { songs: state.songs || [], events: state.events || evSrc() || [] };
  const title = (id) => { const s = (state.songs || []).find((x) => x.id === id); return s ? s.title : '? ' + id; };
  const evName = (id) => { const e = liveEvents(state).find((x) => x.id === id); return e ? (e.title || 'событие') + ' ' + fmt(e.start) : '? ' + id; };
  return ops.map((o) => {
    if (o.op === 'event') return '+ ' + (o.title || 'Событие') + ' · ' + o.date + ' ' + o.time + (o.songs ? ' · песен: ' + o.songs.length : '') + (o.songs ? ': ' + o.songs.slice(0, 4).map(title).join(', ') + (o.songs.length > 4 ? '…' : '') : '');
    if (o.op === 'setlist') return evName(o.ref) + ': ' + [o.songs ? 'сет-лист — ' + o.songs.length + ' песен' : '', o.add ? '+ ' + o.add.map(title).join(', ') : '', o.remove ? '− ' + o.remove.map(title).join(', ') : '',
      o.tr ? 'тональность: ' + Object.entries(o.tr).map(([id, v]) => title(id) + ' ' + (v > 0 ? '+' : '') + v).join(', ') : '', o.bpm ? 'темп: ' + Object.entries(o.bpm).map(([id, v]) => title(id) + ' ' + v).join(', ') : ''].filter(Boolean).join('; ');
    if (o.op === 'eventedit') return evName(o.ref) + ' → ' + [o.title != null ? 'название «' + o.title + '»' : '', o.date ? o.date : '', o.time ? o.time : '', o.place != null ? 'место ' + o.place : ''].filter(Boolean).join(', ');
    return '− ' + evName(o.ref);
  });
}

// Данные для модели: ближайшие и недавние события с составом сет-листа
export function eventsContext(state, now = Date.now()) {
  const songs = new Map((state.songs || []).map((s) => [s.id, s]));
  const list = liveEvents(state).filter((e) => (e.start || 0) >= now - 7 * 86400000 && (e.start || 0) <= now + 90 * 86400000).sort((a, b) => a.start - b.start).slice(0, 15);
  if (!list.length) return 'СОБЫТИЯ: нет ближайших событий календаря.';
  return 'СОБЫТИЯ (календарь, id | когда | тип | название | сет-лист):\n' + list.map((e) => [e.id, fmt(e.start), e.kind || '', e.title || '',
    (e.songs || []).map((id) => { const s = songs.get(id), tr = ((e.stage || {})[id] || {}).tr; return (s ? s.title : '?' + id) + ' [' + id + ']' + (tr ? ' (' + (tr > 0 ? '+' : '') + tr + ')' : ''); }).join('; ') || 'без песен'].join(' | ')).join('\n');
}

export const EVENT_PROMPT = [
  '8) События календаря и сет-листы (данные «СОБЫТИЯ»): блок ```melete-event с массивом правок; песни — только по id из списка песен ниже.',
  '{"op":"event","title":"Служение","date":"ГГГГ-ММ-ДД","time":"10:00","dur":90,"kind":"concert","songs":["<id>","<id>"],"tr":{"<id>":-2},"bpm":{"<id>":72},"place":"","note":""} — новое событие с сет-листом (kind: rehearsal репетиция, lesson урок, concert выступление/служение, recording запись); songs — порядок песен; tr — сдвиг тональности в полутонах; bpm — темп песни в сет-листе.',
  '{"op":"setlist","ref":"<id события>","songs":[…]} — задать состав и порядок; вместо songs можно "add":[…] и "remove":[…]; tr и bpm — как выше.',
  '{"op":"eventedit","ref":"<id события>","title":"…","date":"ГГГГ-ММ-ДД","time":"ЧЧ:ММ","place":"…","note":"…"} — перенести или переименовать; {"op":"eventdel","ref":"<id события>"} — убрать событие.',
  'Сет-лист — это событие с песнями: когда просят «составь сет-лист», создай событие (op event) с песнями, не списком в тексте. Дату бери из просьбы; нет даты — спроси одним вопросом. Не обещай, что уже сделано: применяет человек.',
].join('\n');
