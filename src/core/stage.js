// Сет-лист и сцена: логика без DOM. Сет-лист — событие календаря с песнями (ev.songs — порядок), у каждого пункта
// свои настройки (ev.stage[songId]): темп и клик, отсчёт такта перед минусовкой, пэд в тональности песни,
// минусовка (запись песни), сдвиг тональности, текст с аккордами. Чего человек не задал — берётся из песни:
// темп — целевой (или из настроек метронома песни), пэд — если тональность известна, минусовка — первая запись песни.
import { chordsIn, degreesIn } from '../music/lyrics.js';
import { tonicIsMinor } from '../music/degrees.js';
import { detectKey, keyLabel, parseNote, shiftKey } from '../music/transpose.js';
import { fileSongs } from './files.js';
import { allKeys } from './songkeys.js';

// Тональность песни { pc, minor, sharp } — указанная, по аккордам текста или по ступеням; null — неизвестна
const keyObj = (name) => { const k = name && parseNote(name); return k ? { pc: k.pc, minor: /m$/.test(name), sharp: k.acc > 0 ? true : k.acc < 0 ? false : null, given: true } : null; };
export function songKey(song) {
  if (!song) return null;
  const g = keyObj(song.key);
  if (g) return g;
  const det = song.notes ? detectKey(chordsIn(song.notes)) : null;
  if (det) return det;
  const d = song.notes ? degreesIn(song.notes) : [];
  return d.length ? (tonicIsMinor(d) ? { pc: 9, minor: true, sharp: null, assumed: true } : { pc: 0, minor: false, sharp: null, assumed: true }) : null;
}

export const clampBpm = (v) => Math.max(20, Math.min(300, Math.round(+v || 0)));
export const TR_MAX = 6;
// Капо: аккорды показываются формами на capo ладов ниже, звучит та же тональность (у песни — song.capo, в сет-листе — своё)
export const CAPO_MAX = 7;
export const capoClamp = (v) => Math.max(0, Math.min(CAPO_MAX, Math.round(+v || 0)));

// Выбранная в пункте сет-листа тональность песни (ev.stage[id].key): только из тональностей песни и не основная, иначе '' (основная).
// Выбор хранится именем, а не сдвигом: песня может поменять тональности — пункт тогда читается как основная, данные не портятся.
export function pickedKey(o, song) {
  const k = o && typeof o.key === 'string' ? o.key : '';
  return k && song && k !== song.key && allKeys(song).includes(k) ? k : '';
}
// Сдвиг (полутоны, −6…+5) от основной тональности песни к выбранной; 0, если выбора нет или основная неизвестна
export function pickShift(song, pick) {
  const a = songKey(song), b = keyObj(pick);
  return a && b ? ((b.pc - a.pc + 18) % 12) - 6 : 0;
}

// Записи песни, подходящие для минусовки (аудио)
export const tracksOf = (files, songId) => (files || []).filter((r) => (!r.kind || r.kind === 'audio') && fileSongs(r).includes(songId));

// Примерная длительность песни, секунды (song.len, слово автора 02.01.2027): одна на все сет-листы; нет поля — не задана
export const LEN_STEP = 15, LEN_MAX = 3600;
export const lenClamp = (v) => Math.max(0, Math.min(LEN_MAX, Math.round(+v || 0)));
// Шаг −/+ : от заданной или от cur (3:30 по умолчанию), ровными четвертями минуты, не меньше 15 секунд
export const lenStep = (cur, d) => lenClamp(Math.max(LEN_STEP, (Math.round(cur / LEN_STEP) + d) * LEN_STEP));

// Пункт сет-листа с настройками по умолчанию. files — аудиозаписи (app.files.list('audio'))
export function itemOf(ev, song, files = []) {
  const o = ((ev && ev.stage) || {})[song.id] || {}, key = songKey(song);
  const bpm0 = +song.targetBpm || (song.metro && +song.metro.bpm) || +song.currentBpm || 0;
  const tracks = tracksOf(files, song.id), track = o.track === '' ? '' : o.track && tracks.some((r) => r.id === o.track) ? o.track : tracks[0] ? tracks[0].id : '';
  const trUser = Math.max(-TR_MAX, Math.min(TR_MAX, Math.round(+o.tr || 0)));
  // у песни несколько тональностей: пункт может играть другую — текст сдвигается на разницу, личный сдвиг trUser — сверху
  const kpick = pickedKey(o, song), kobj = kpick ? keyObj(kpick) : null, baseKey = kobj || key;
  const tr = trUser + (kobj ? pickShift(song, kpick) : 0);
  return {
    songId: song.id,
    bpm: o.bpm ? clampBpm(o.bpm) : bpm0 ? clampBpm(bpm0) : 0,
    click: o.click != null ? !!o.click : !!bpm0 && !track, // с минусовкой клик по умолчанию не нужен
    count: o.count != null ? !!o.count : !!track && !!bpm0, // отсчёт такта перед минусовкой
    pad: o.pad != null ? !!o.pad && !!baseKey : !!baseKey && !track,
    track,
    tr, // полный сдвиг текста от основной тональности (выбор + личный); пишется в пункт только trUser
    trUser,
    kpick,
    keys: allKeys(song),
    baseKey, // тональность пункта до личного сдвига: выбранная или основная
    capo: o.capo != null ? capoClamp(o.capo) : capoClamp(song.capo),
    // автопрокрутка текста: по минусовке (точно за ней) или по длительности песни (сек; по умолчанию — длительность записи)
    scroll: o.scroll != null ? !!o.scroll : true,
    dur: o.dur != null ? Math.max(0, Math.round(+o.dur || 0)) : song.len > 0 ? lenClamp(song.len) : Math.round(+((tracks.find((r) => r.id === track) || {}).dur) || 0),
    text: o.text != null ? !!o.text : !!song.notes,
    note: typeof o.note === 'string' ? o.note : '', // заметка музыканта к песне: видна в списке сцены
    key: baseKey ? shiftKey(baseKey, trUser) : null,
    srcKey: key,
  };
}

// Изменить настройки пункта (только заданные поля)
export function setItem(ev, songId, patch) {
  const all = (ev.stage ||= {}), cur = { ...(all[songId] || {}) };
  Object.entries(patch).forEach(([k, v]) => { if (v == null) delete cur[k]; else cur[k] = v; });
  if (cur.bpm != null) cur.bpm = clampBpm(cur.bpm);
  if (cur.tr != null) cur.tr = Math.max(-TR_MAX, Math.min(TR_MAX, Math.round(cur.tr)));
  if (cur.capo != null) cur.capo = capoClamp(cur.capo);
  if (cur.key != null && (typeof cur.key !== 'string' || !keyObj(cur.key))) delete cur.key;
  if (cur.note != null) cur.note = String(cur.note).slice(0, 300);
  if (cur.dur != null) cur.dur = Math.max(0, Math.min(3600, Math.round(+cur.dur || 0)));
  all[songId] = cur;
  return ev;
}

// Переставить песню: i — откуда, d — на сколько (−1 вверх, +1 вниз)
export function moveSong(ev, i, d) {
  const L = ev.songs || [], j = i + d;
  if (i < 0 || i >= L.length || j < 0 || j >= L.length) return ev;
  [L[i], L[j]] = [L[j], L[i]];
  return ev;
}

// Тональности пункта одной строкой: сначала играемая (с личным сдвигом), затем остальные песни — «G·Em·A»; у песни с одной — как раньше
export function keysLine(it) {
  if (!it.key) return '';
  const own = keyLabel(it.key), cur = it.kpick || it.keys[0], rest = it.keys.filter((k) => k !== cur && k !== it.keys[0] || (k === it.keys[0] && k !== cur));
  return [own, ...rest].join('·');
}
// Правка пункта по выбору: основная — выбор снимается (пункт читается как у песни), другая — запоминается
export const pickPatch = (song, k) => ({ key: !k || k === song.key ? null : k });
// Полный сдвиг текста пункта (выбранная тональность + личный сдвиг): для гостей и мест, где нет полного itemOf
export const trOf = (ev, song) => { const o = ((ev && ev.stage) || {})[song.id] || {}, p = pickedKey(o, song); return Math.max(-TR_MAX, Math.min(TR_MAX, Math.round(+o.tr || 0))) + (p ? pickShift(song, p) : 0); };

// Песни сет-листа, которые ещё есть в библиотеке (по порядку)
export const setSongs = (ev, songById) => (ev.songs || []).map((id) => songById(id)).filter(Boolean);

/* ---------- отрывки Писания и заметки в сет-листе (слово автора 06.12.2026) ---------- */
// Между песнями можно поставить отрывок из Библии (читают со сцены) или заметку. Это пункты ev.songs с особыми id ('xb…' — отрывок,
// 'xn…' — заметка), описание — в ev.items[id] = { kind:'bible', ref, text } | { kind:'note', title, text }; текст отрывка кладётся сразу
// (снимок из встроенной Библии — работает без сети). Старые места, которые читают только песни (setSongs), эти пункты не видят.
export const isExtraId = (id) => typeof id === 'string' && /^x[bn]/.test(id);
export function extraSong(ev, id) {
  const it = ev && ev.items && ev.items[id];
  if (!it || (it.kind !== 'bible' && it.kind !== 'note')) return null;
  const text = String(it.text || '');
  const title = it.kind === 'bible' ? String(it.ref || '') : String(it.title || text.split('\n')[0] || '').slice(0, 60);
  return { id, extra: it.kind, title, artist: '', notes: text, created: 0 };
}
// Всё, что идёт по сцене по порядку: песни и особые пункты
export const setEntries = (ev, songById) => (ev.songs || []).map((id) => songById(id) || extraSong(ev, id)).filter(Boolean);


// Длина такта в секундах (отсчёт перед минусовкой)
export const barSec = (bpm, num = 4) => (bpm > 0 ? (60 / bpm) * Math.max(1, num) : 0);

// Последнее место на сцене (sessionStorage): продолжить после сбоя или перезапуска, если прошло не больше 6 часов
export const RESUME_MS = 6 * 3600000;
export const resumeOk = (r, now = Date.now()) => !!r && typeof r.ev === 'string' && Number.isInteger(r.i) && r.i >= 0 && now - (+r.at || 0) < RESUME_MS;

// Аккорды над словами: строка «[G]О Господь мой [C]Бог» → строка аккордов и строка текста (моноширинный шрифт —
// аккорд стоит над своим слогом). Строки без квадратных скобок — как есть
export function chordsAbove(txt) {
  return String(txt || '').split('\n').map((line) => {
    if (!/\[[^\]]+\]/.test(line)) return line;
    let ch = '', tx = '';
    line.split(/(\[[^\]]+\])/).forEach((part) => {
      const m = /^\[([^\]]+)\]$/.exec(part);
      if (m) {
        if (ch.length > tx.length) tx += ' '.repeat(ch.length - tx.length); // два аккорда подряд — не слипаются
        ch += ' '.repeat(Math.max(0, tx.length - ch.length)) + m[1] + ' ';
      } else tx += part;
    });
    return ch.trimEnd() + '\n' + tx;
  }).join('\n');
}

/* ---------- рабочая сцена (без события) и темп ---------- */
// «Сцена» открывается и без события — как рабочий инструмент (слово автора 22.11.2026): сет-лист хранится в настройках,
// у песен те же настройки пункта (ev.stage), что и у события.
export const WORK = '_work';
export function workEvent(settings) {
  const w = settings.stageWork || (settings.stageWork = { id: WORK, songs: [], stage: {} });
  w.id = WORK; w.songs = Array.isArray(w.songs) ? w.songs : []; w.stage = w.stage || {};
  return w;
}
// Состав сет-листа рабочей сцены: песня есть → убрать, нет → добавить в конец; несуществующие id отбрасываются
export function toggleWorkSong(w, id, songById) {
  const i = w.songs.indexOf(id);
  if (i >= 0) w.songs.splice(i, 1); else if (songById(id)) w.songs.push(id);
  w.songs = w.songs.filter((x) => songById(x));
  return w.songs.includes(id);
}
// Темп «по касанию»: метки времени (мс) последних касаний → bpm по среднему интервалу; пауза дольше 2,5 с начинает счёт заново;
// меньше двух касаний — null. Возвращает { bpm, times } — times хранить для следующего касания
export function tapTempo(times, now) {
  const t = (times.length && now - times[times.length - 1] > 2500 ? [] : times.slice(-5)).concat(now);
  if (t.length < 2) return { bpm: null, times: t };
  const iv = (t[t.length - 1] - t[0]) / (t.length - 1);
  return { bpm: clampBpm(60000 / iv), times: t };
}
