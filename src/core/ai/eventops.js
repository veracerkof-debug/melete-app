// События календаря и сет-листы от нейросети (слово автора 29.11.2026: «ИИ не смог создать сет-лист»). Блок ```melete-event —
// массив правок: создать событие с песнями, поменять состав и порядок сет-листа, сдвинуть тональность или темп песни в сет-листе,
// перенести или убрать событие. Применяет человек (карточка предложения), всё обратимо (undo). Без DOM.
import { liveEvents, newEvent, saveEvent } from '../calendar.js';
import { setItem, pickPatch, pickedKey, TR_MAX, CAPO_MAX } from '../stage.js';
import { allKeys } from '../songkeys.js';
import { parseKey } from '../songinfo.js';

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
const strMap = (v, n) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {}; for (const [k, x] of Object.entries(v)) if (typeof x === 'string' || typeof x === 'number') o[k] = str(x, n);
  return Object.keys(o).length ? o : undefined;
};
// выбранная тональность пункта: { "<id песни>": "G" } — только допустимые названия (применяется, если она есть у песни)
const keyMap = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {}; for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && parseKey(x.trim())) o[k] = x.trim();
  return Object.keys(o).length ? o : undefined;
};
// флаги пункта: { "<id песни>": { click, count, pad, scroll, text } } — только булевы
export const FLAGS = ['click', 'count', 'pad', 'scroll', 'text'];
const flagMap = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {};
  for (const [k, x] of Object.entries(v)) { if (!x || typeof x !== 'object') continue; const f = {}; for (const n of FLAGS) if (typeof x[n] === 'boolean') f[n] = x[n]; if (Object.keys(f).length) o[k] = f; }
  return Object.keys(o).length ? o : undefined;
};
const startOf = (date, time) => { const [y, m, d] = date.split('-').map(Number), [h, mi] = (timeRe.test(time || '') ? time : '10:00').split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };

// Проверка одной правки модели → чистая правка или null
export function cleanEventOp(o) {
  if (!o || typeof o !== 'object') return null;
  const base = { songs: idList(o.songs), add: idList(o.add), remove: idList(o.remove), tr: numMap(o.tr, -TR_MAX, TR_MAX), bpm: numMap(o.bpm, 20, 400),
    capo: numMap(o.capo, 0, CAPO_MAX), pkey: keyMap(o.itemKey), idur: numMap(o.itemDur, 0, 3600), inote: strMap(o.itemNote, 300), flags: flagMap(o.flags) };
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
    if (KINDS.includes(o.kind)) r.kind = o.kind;
    if (o.dur != null && Number.isFinite(+o.dur)) r.dur = Math.max(10, Math.min(600, Math.round(+o.dur)));
    return Object.keys(r).length > 2 ? r : null;
  }
  if (o.op === 'copy') { // дубль сет-листа на другой день: песни и настройки пунктов переносятся
    if (typeof o.ref !== 'string' || !dateRe.test(o.date || '')) return null;
    const r = { op: 'copy', ref: o.ref, date: o.date, title: o.title != null ? str(o.title, 80) : undefined };
    if (timeRe.test(o.time || '')) r.time = o.time;
    return r;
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
    if (o.capo) for (const [id, v] of Object.entries(o.capo)) if (ev.songs.includes(id)) setItem(ev, id, { capo: v });
    if (o.idur) for (const [id, v] of Object.entries(o.idur)) if (ev.songs.includes(id)) setItem(ev, id, { dur: v });
    if (o.inote) for (const [id, v] of Object.entries(o.inote)) if (ev.songs.includes(id)) setItem(ev, id, { note: v });
    if (o.flags) for (const [id, v] of Object.entries(o.flags)) if (ev.songs.includes(id)) setItem(ev, id, v);
    if (o.pkey) for (const [id, v] of Object.entries(o.pkey)) { const sg = (state.songs || []).find((x) => x.id === id); if (ev.songs.includes(id) && sg && allKeys(sg).includes(v)) setItem(ev, id, pickPatch(sg, v)); }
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
      if (o.kind) ev.kind = o.kind;
      if (o.dur) ev.end = ev.start + o.dur * 60000;
      if (o.date || o.time) {
        const d0 = new Date(ev.start), date = o.date || [d0.getFullYear(), String(d0.getMonth() + 1).padStart(2, '0'), String(d0.getDate()).padStart(2, '0')].join('-');
        const time = o.time || String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0'), len = (ev.end || ev.start + 3600000) - ev.start;
        ev.start = startOf(date, time); ev.end = ev.start + len;
      }
      saveEvent(store, ev); n++;
    } else if (o.op === 'copy') {
      const src = evOf(o.ref); if (!src) continue;
      const len = (src.end || src.start + 3600000) - src.start, d0 = new Date(src.start), time = o.time || String(d0.getHours()).padStart(2, '0') + ':' + String(d0.getMinutes()).padStart(2, '0'), start = startOf(o.date, time);
      const ev = newEvent(start, now, { title: o.title != null && o.title !== '' ? o.title : src.title, kind: src.kind, start, end: start + len, place: src.place, note: src.note,
        songs: (src.songs || []).slice(), stage: JSON.parse(JSON.stringify(src.stage || {})) });
      remember(ev.id, null); saveEvent(store, ev); n++;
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
      o.tr ? 'тональность: ' + Object.entries(o.tr).map(([id, v]) => title(id) + ' ' + (v > 0 ? '+' : '') + v).join(', ') : '', o.bpm ? 'темп: ' + Object.entries(o.bpm).map(([id, v]) => title(id) + ' ' + v).join(', ') : '',
      o.capo ? 'капо: ' + Object.entries(o.capo).map(([id, v]) => title(id) + ' ' + v).join(', ') : '', o.idur ? 'длительность: ' + Object.entries(o.idur).map(([id, v]) => title(id) + ' ' + v + ' с').join(', ') : '',
      o.inote ? 'заметки: ' + Object.keys(o.inote).map(title).join(', ') : '', o.pkey ? 'тональность песни: ' + Object.entries(o.pkey).map(([id, v]) => title(id) + ' ' + v).join(', ') : '', o.flags ? 'клик/отсчёт/пэд: ' + Object.keys(o.flags).map(title).join(', ') : ''].filter(Boolean).join('; ');
    if (o.op === 'eventedit') return evName(o.ref) + ' → ' + [o.title != null ? 'название «' + o.title + '»' : '', o.date ? o.date : '', o.time ? o.time : '', o.place != null ? 'место ' + o.place : '', o.kind ? 'тип ' + o.kind : '', o.dur ? o.dur + ' мин' : ''].filter(Boolean).join(', ');
    if (o.op === 'copy') return '⧉ ' + evName(o.ref) + ' → ' + (o.title || '') + ' ' + o.date + (o.time ? ' ' + o.time : '');
    return '− ' + evName(o.ref);
  });
}

// Данные для модели: ближайшие и недавние события с составом сет-листа
const DAYMS = 86400000, ymd = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const one = (v) => String(v == null ? '' : v).replace(/[\r\n|]+/g, ' ').trim();
// Пункт сет-листа: название [id] (сдвиг, темп, капо, длительность, заметка — что задано)
function itemText(e, id, songs) {
  const s = songs.get(id), o = (e.stage || {})[id] || {};
  const pk = s ? pickedKey(o, s) : '', ks = s ? allKeys(s) : [];
  const extra = [ks.length > 1 ? 'тональности ' + ks.join('·') + (pk ? ', играем ' + pk : '') : '', o.tr ? (o.tr > 0 ? '+' : '') + o.tr : '', o.bpm ? o.bpm + ' bpm' : '', o.capo ? 'капо ' + o.capo : '', o.dur ? o.dur + ' с' : '', o.note ? '«' + one(o.note).slice(0, 80) + '»' : ''].filter(Boolean).join(', ');
  return (s ? one(s.title) : '?' + id) + ' [' + id + ']' + (extra ? ' (' + extra + ')' : '');
}
export function eventsContext(state, now = Date.now()) {
  const songs = new Map((state.songs || []).map((s) => [s.id, s]));
  const list = liveEvents(state).filter((e) => (e.start || 0) >= now - 7 * DAYMS && (e.start || 0) <= now + 90 * DAYMS).sort((a, b) => a.start - b.start).slice(0, 15);
  if (!list.length) return 'СОБЫТИЯ: нет ближайших событий календаря.';
  return 'СОБЫТИЯ (календарь, id | когда | тип | название | сет-лист):\n' + list.map((e) => [e.id, fmt(e.start), e.kind || '', e.title || '', (e.songs || []).map((id) => itemText(e, id, songs)).join('; ') || 'без песен'].join(' | ')).join('\n');
}
// Запрос {"q":"setlists","from":"ГГГГ-ММ-ДД","to":"ГГГГ-ММ-ДД"}: события с составом за период (история — до 180 дней назад, вперёд — 90)
export const HISTORY_DAYS = 180;
export function setlistsAnswer(state, { from, to } = {}, now = Date.now()) {
  const songs = new Map((state.songs || []).map((s) => [s.id, s]));
  const lo = now - HISTORY_DAYS * DAYMS, t0 = Math.max(lo, from ? new Date(from + 'T00:00:00').getTime() : lo), t1 = to ? new Date(to + 'T23:59:59').getTime() : now + 90 * DAYMS;
  const list = liveEvents(state).filter((e) => (e.songs || []).length && (e.start || 0) >= t0 && (e.start || 0) <= t1).sort((a, b) => a.start - b.start);
  if (!list.length) return 'Сет-листов за этот период нет (история — не глубже ' + HISTORY_DAYS + ' дней).';
  const shown = list.slice(-40);
  return 'СЕТ-ЛИСТЫ ' + ymd(t0) + ' … ' + ymd(t1) + (list.length > shown.length ? ' (показаны последние ' + shown.length + ' из ' + list.length + ')' : '') + '. Строка: id | дата | тип | название | пункты по порядку\n' +
    shown.map((e) => [e.id, ymd(e.start), e.kind || '', one(e.title), (e.songs || []).map((id) => itemText(e, id, songs)).join('; ')].join(' | ')).join('\n');
}

export const EVENT_PROMPT = [
  '8) События календаря и сет-листы (данные «СОБЫТИЯ»): блок ```melete-event с массивом правок; песни — только по id из списка песен ниже.',
  '{"op":"event","title":"Служение","date":"ГГГГ-ММ-ДД","time":"10:00","dur":90,"kind":"concert","songs":["<id>","<id>"],"tr":{"<id>":-2},"bpm":{"<id>":72},"place":"","note":""} — новое событие с сет-листом (kind: rehearsal репетиция, lesson урок, concert выступление/служение, recording запись); songs — порядок песен; tr — сдвиг тональности в полутонах; bpm — темп песни в сет-листе.',
  '{"op":"setlist","ref":"<id события>","songs":[…]} — задать состав и порядок; вместо songs можно "add":[…] и "remove":[…]; tr и bpm — как выше.',
  '{"op":"eventedit","ref":"<id события>","title":"…","date":"ГГГГ-ММ-ДД","time":"ЧЧ:ММ","place":"…","note":"…"} — перенести или переименовать; {"op":"eventdel","ref":"<id события>"} — убрать событие.',
  'Подробнее о пунктах сет-листа (в любой правке с песнями; ключи — id песен): "capo":{"<id>":0–7} каподастр, "itemDur":{"<id>":секунд} длительность пункта, "itemNote":{"<id>":"заметка"}, "itemKey":{"<id>":"G"} (какую из тональностей песни играем в этом пункте; только из списка тональностей песни в данных, первая в списке — основная), "flags":{"<id>":{"click":true,"count":false,"pad":true,"scroll":true,"text":true}} — клик, отсчёт такта, пэд, автопрокрутка, показ текста. У eventedit: ещё "kind" и "dur" (минуты).',
  '{"op":"copy","ref":"<id события>","date":"ГГГГ-ММ-ДД","time":"ЧЧ:ММ","title":"…"} — копия сет-листа на другой день (песни и настройки пунктов те же); историю сет-листов за полгода можно запросить: {"q":"setlists","from":"ГГГГ-ММ-ДД","to":"ГГГГ-ММ-ДД"}.',
  'Сет-лист — это событие с песнями: когда просят «составь сет-лист», создай событие (op event) с песнями, не списком в тексте. Дату бери из просьбы; нет даты — спроси одним вопросом. Не обещай, что уже сделано: применяет человек.',
].join('\n');
