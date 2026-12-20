// «Блокнот → Песня» (макет 13.12.2026, экран «Добавить песню в заметку»): логика без DOM.
// Подсказки «Часто», «В сет-листе», «Недавние», поиск по библиотеке, тональность пунктом панели (12 нот, мажор/минор)
// и подсказка сдвига от оригинала («+2 пт»). В заметку песня ложится в прежнем виде строки сет-листа-копии:
// ссылка [[s:id|Название]] и « · тональность» (как notebook.js: setlistPage), новых полей данных нет.
import { MAJ_NAMES, MIN_NAMES, pcOf } from './notes.js';
import { encodeRef } from './notebook.js';

export const DAY = 86400000;
export const BPM_MIN = 20, BPM_MAX = 300;

// Тональность строкой — тем же написанием, что у песни (core/songinfo.js: keyName): «C», «F♯», «Am», «C♯m»
export const keyStr = (pc, minor) => (minor ? MIN_NAMES[((pc % 12) + 12) % 12] + 'm' : MAJ_NAMES[((pc % 12) + 12) % 12]);
// Строка тональности → { pc, minor } или null (принимает и «#», «b»: «F#», «Bbm»)
export function keyOf(k) {
  if (!k || typeof k !== 'string') return null;
  const s = k.trim().replace(/#/g, '♯').replace(/^([A-G])b/, '$1♭');
  const minor = /m$/.test(s), n = minor ? s.slice(0, -1) : s;
  if (!/^[A-G][♯♭]?$/.test(n)) return null;
  return { pc: pcOf(n), minor };
}
// Сдвиг тоники от оригинала в полутонах, ближайший путь −5…+6; нет одной из тональностей — null
export function shiftOf(orig, pick) {
  if (!orig || !pick) return null;
  let d = (((pick.pc - orig.pc) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}
// Подпись сдвига: 0 и тот же лад — «оригинал» ('orig'), иначе число со знаком («+2», «−3», «0»)
export function shiftText(orig, pick) {
  const d = shiftOf(orig, pick);
  if (d == null) return '';
  if (d === 0 && !!orig.minor === !!pick.minor) return 'orig';
  return d > 0 ? '+' + d : d < 0 ? '−' + -d : '0';
}

// Поиск: без регистра, «ё» = «е», апострофы узбекской латиницы — одним видом
export const fold = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ'‘’`]/g, "'").replace(/\s+/g, ' ').trim();
// Песни по запросу: название и исполнитель; сначала названия, которые начинаются с запроса
export function searchSongs(songs, q, limit = 60) {
  const f = fold(q);
  if (!f) return [];
  const hit = (songs || []).filter((s) => s && fold(s.title + ' ' + (s.artist || '')).includes(f));
  const starts = (s) => (fold(s.title).startsWith(f) ? 0 : 1);
  return hit.sort((a, b) => starts(a) - starts(b) || String(a.title).localeCompare(String(b.title))).slice(0, limit);
}

// Ближайший сет-лист: первый в списке сцены (setlistsOf кладёт ближайшие впереди первыми), если он не старше вчерашнего дня
export function nearestSet(list, now = Date.now()) {
  const x = (list || []).find((l) => l && l.n > 0);
  return x && (+x.start || 0) >= now - DAY ? x : null;
}

// Подсказки при пустом поиске. songs — ctx.songs(), stats — ctx.songStats(), setIds — песни ближайшего сет-листа.
// often — больше всего времени занятий; recent — последнее занятие или добавление. Одна песня может стоять в разных группах
// (в макете группы независимы), внутри группы — один раз. → { often, set, recent } (списки песен)
export function suggestions(songs, stats = {}, setIds = [], n = 5) {
  const by = new Map((songs || []).map((s) => [s.id, s]));
  const st = (id) => stats[id] || { sec: 0, last: 0, added: 0 };
  const often = (songs || []).filter((s) => st(s.id).sec > 0).sort((a, b) => st(b.id).sec - st(a.id).sec).slice(0, n);
  const set = [...new Set(setIds || [])].map((id) => by.get(id)).filter(Boolean);
  const when = (s) => Math.max(st(s.id).last || 0, st(s.id).added || 0);
  const recent = (songs || []).filter((s) => when(s) > 0).sort((a, b) => when(b) - when(a)).slice(0, n);
  return { often, set, recent };
}

// Темп ручной песни: пусто — без темпа; иначе 20…300
export function bpmOf(v) {
  const n = Math.round(+String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.max(BPM_MIN, Math.min(BPM_MAX, n)) : 0;
}
// Поля ручной песни → { ok, song } или { ok: false, reason: 'title' }
export function manualSong(f = {}) {
  const title = String(f.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!title) return { ok: false, reason: 'title' };
  return { ok: true, song: { title, artist: String(f.artist || '').replace(/\s+/g, ' ').trim().slice(0, 200), bpm: bpmOf(f.bpm) || '', key: f.key || null, notes: String(f.notes || '') } };
}

// Текст вставки в заметку: ссылка на песню и « · тональность» (строка как в сет-листе-копии)
export const songLine = (id, title, key) => encodeRef('s', id, title) + (key ? ' · ' + key : '');
