// Запросы нейросети на чтение (слово автора 26.11.2026): блок ```melete-query с массивом [{"q":"project"},{"q":"recording","id":"…"}].
// Приложение само отвечает на них, если подключён свой API (до ROUNDS_MAX кругов, только чтение), а в ручном режиме человек копирует
// «ответ приложения» и приносит его нейросети. Каждый запрос — через ту же категорию доступа, что и контекст: закрыта — отказ с причиной.
// Тексты песен выдаются только при открытой категории «Тексты песен»; их можно читать порциями до TEXT_MAX знаков (`all` + `from`). Без DOM и сети.
import { canRead } from './config.js';
import { keysText } from '../songkeys.js';
import { mediaContext, recDetail, songsContext, songFacts } from './context.js';
import { studioContext } from '../../music/studioai.js';
import { INSTRUMENTS, DRUMS } from '../../music/project.js';
import { setlistsAnswer } from './eventops.js';
import { showContext } from './showops.js';
import { scenesContext } from './sceneops.js';
import { noteText } from './noteops.js';
import { settingsContext } from './settingsops.js';
import { mmss } from '../../music/show.js';

export const QUERY_MAX = 6, RESULT_MAX = 14000, TEXT_MAX = 90000, TEXT_IDS = 40, ROUNDS_MAX = 12;
// запрос → категория доступа (null — всегда можно)
export const QUERY_CAT = { projects: 'studio', project: 'studio', songs: 'songs', song: 'songs', songtext: 'text', recordings: 'media', recording: 'media', instruments: null, diag: 'log', setlists: 'sets', show: 'show', shownumber: 'show', scenes: 'scenes', settings: 'settings', note: 'notes' };
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const one = (v) => String(v == null ? '' : v).replace(/[\r\n|]+/g, ' ').trim();

// [{ q, id? }] из ответа модели → допустимые запросы
export function cleanQueries(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, QUERY_MAX).map((o) => {
    if (!o || typeof o.q !== 'string' || !(o.q in QUERY_CAT)) return null;
    const out = { q: o.q };
    if (typeof o.id === 'string' && o.id.trim()) out.id = o.id.trim().slice(0, 60);
    if (o.q === 'songtext' && o.all) { out.all = true; const f = Math.floor(+o.from); out.from = f > 0 && f < 1e6 ? f : 1; return out; }
    if (o.q === 'songtext') { out.ids = (Array.isArray(o.ids) ? o.ids : [o.id]).map((v) => String(v == null ? '' : v).trim().slice(0, 60)).filter(Boolean).slice(0, TEXT_IDS); if (!out.ids.length) return null; }
    if (o.q === 'setlists') { const d = /^\d{4}-\d{2}-\d{2}$/; if (d.test(o.from || '')) out.dfrom = o.from; if (d.test(o.to || '')) out.dto = o.to; }
    if (o.q === 'songs') { const f = Math.floor(+o.from); if (f > 0 && f < 1e6) out.from = f; if (typeof o.like === 'string' && o.like.trim()) out.like = o.like.trim().slice(0, 60); }
    return out;
  }).filter(Boolean);
}
export const describeQueries = (qs) => (qs || []).map((x) => x.q + (x.id ? ' ' + x.id : '') + (x.ids ? ' ' + x.ids.length : '') + (x.all ? ' все' : '') + (x.like ? ' «' + x.like + '»' : '') + (x.from ? ' с ' + x.from : ''));

// Ответ приложения: текст для модели. data — { songs, recs, used, studio (открытый проект), projects }
export function answerQueries(qs, data, cfg) {
  const out = (qs || []).map((x, i) => {
    const head = '### Запрос ' + (i + 1) + ': ' + x.q + (x.id ? ' ' + x.id : '');
    const cat = QUERY_CAT[x.q];
    if (cat && !canRead(cfg, cat)) return head + '\nНЕТ ДОСТУПА: категория «' + cat + '» закрыта человеком в настройках нейросети.';
    try { return head + '\n' + one1(x, data, cfg); } catch { return head + '\nОШИБКА: не удалось собрать ответ.'; }
  });
  const s = out.join('\n\n'), max = (qs || []).some((x) => x.q === 'songtext') ? TEXT_MAX + 3000 : RESULT_MAX;
  return s.length > max ? s.slice(0, max) + '\n… (ответ обрезан: спросите точнее)' : s;
}
function one1(x, d, cfg0) {
  const songs = d.songs || [], recs = d.recs || [];
  if (x.q === 'diag') return d.diag ? d.diag() : 'Данных самодиагностики нет.';
  if (x.q === 'setlists') return setlistsAnswer({ songs, events: d.events || [] }, { from: x.dfrom, to: x.dto }, d.now || Date.now());
  if (x.q === 'show') return (d.show && showContext(d.show, recs)) || 'Пульт выступления пуст: выступлений и номеров нет.';
  if (x.q === 'shownumber') {
    const n = ((d.show && d.show.events) || []).filter((e) => !e.deleted).flatMap((e) => e.numbers || []).find((q) => q.id === x.id); if (!n) return 'Номера с таким id нет.';
    return [n.id, one(n.title), 'тональность сдвиг ' + (n.shift || 0), 'темп ×' + (n.tempo || 1), 'громкость ' + n.level, 'вход ' + (n.fadeIn || 0) + ' с, уход ' + (n.fadeOut || 0) + ' с'].join(' | ') +
      '\nТайм-коды подсказок: ' + ((n.cues || []).map((c) => mmss(c.t) + ' ' + one(c.text)).join('; ') || 'нет') + '\nПрограмма по времени записи: ' + ((n.prog || []).map((p) => mmss(p.t) + ' ' + ['key' in p ? 'тон ' + p.key : '', 'tempo' in p ? 'темп ×' + p.tempo : '', 'level' in p ? 'гр. ' + p.level : '', p.ramp ? 'плавно ' + p.ramp + ' с' : ''].filter(Boolean).join(' ')).join('; ') || 'нет');
  }
  if (x.q === 'scenes') return scenesContext({ scenes: d.scenes, profiles: d.profiles });
  if (x.q === 'note') return noteText((d.state || {}).notebook, x.id);
  if (x.q === 'settings') return settingsContext(d.state || {});
  if (x.q === 'instruments') return 'Звуки для дорожек и партий (inst): ' + INSTRUMENTS.join(', ') + '.\nДорожки ударных: ' + DRUMS.join(', ') + '.';
  if (x.q === 'songs') {
    // постранично (по 400) и по части названия/исполнителя: большая база не помещается в один ответ
    const like = (x.like || '').toLowerCase(), list = like ? songs.filter((s) => !s.deleted && (one(s.title) + ' ' + one(s.artist)).toLowerCase().includes(like)) : songs, from = x.from || 1;
    return songsContext(list.filter((s) => !s.deleted).slice(from - 1), 400) + (x.from || like ? '\n(с номера ' + from + (like ? ', отбор «' + like + '»' : '') + ')' : '');
  }
  if (x.q === 'songtext') {
    if (!canRead(cfg0, 'songs')) return 'НЕТ ДОСТУПА: нужна ещё и категория «Песни».';
    const block = (s) => { const f = songFacts(s); return '=== ' + [s.id, one(s.title), one(s.artist), one(keysText(s, ' / ')), 'языки: ' + (f.langs.join(',') || '—'), 'аккордов: ' + f.chords].join(' | ') + ' ===\n' + (s.notes || '(текста нет)'); };
    // порция ограничена по знакам: что не поместилось, названо в конце вместе с готовым запросом продолжения
    const take = (items, mk) => { const out = []; let used = 0, i = 0; for (; i < items.length; i++) { const b = mk(items[i]); if (out.length && used + b.length > TEXT_MAX) break; out.push(b); used += b.length; } return { text: out.join('\n\n'), done: i }; };
    if (x.all) {
      const list = songs.filter((s) => !s.deleted && !s.archived && s.notes), from = x.from || 1, r = take(list.slice(from - 1), block);
      if (!list.length) return 'Песен с текстом нет.';
      const end = from - 1 + r.done;
      return r.text + '\n\n' + (end < list.length ? 'ПРОДОЛЖЕНИЕ: прочитано песен ' + from + '–' + end + ' из ' + list.length + ' (песни без текста в порции не входят). Следующая порция: {"q":"songtext","all":true,"from":' + (end + 1) + '}' : 'ПОСЛЕДНЯЯ ПОРЦИЯ: песен с текстом всего ' + list.length + '.');
    }
    const found = x.ids.map((id) => songs.find((q) => q.id === id && !q.deleted) || id);
    const r = take(found, (v) => (typeof v === 'string' ? '=== ' + v + ' ===\nПесни с таким id нет.' : block(v)));
    const left = found.slice(r.done).map((v) => (typeof v === 'string' ? v : v.id));
    return r.text + (left.length ? '\n\nНЕ ПОМЕСТИЛИСЬ (запроси следующим запросом): ' + left.join(', ') : '');
  }
  if (x.q === 'song') {
    const s = songs.find((q) => q.id === x.id && !q.deleted); if (!s) return 'Песни с таким id нет.';
    return [s.id, one(s.title), one(s.artist), one(s.genre), one(keysText(s, ' / ')), 'темп цель ' + (s.targetBpm || '—') + ', сейчас ' + (s.currentBpm || '—'), 'каподастр ' + (s.capo || 0), s.notes ? 'текст есть (не выдаётся)' : 'текста нет'].join(' | ');
  }
  if (x.q === 'recordings') return mediaContext(recs, d.used || {}, songs);
  if (x.q === 'recording') { const r = recs.find((q) => q.id === x.id); return r ? recDetail(r) : 'Записи с таким id нет.'; }
  if (x.q === 'projects') {
    const L = (d.projects || []).filter((p) => !p.deleted && !p.looper);
    return L.length ? 'Проекты студии: id | название | темп | тональность | клипов\n' + L.slice(0, 60).map((p) => [p.id, one(p.name), Math.round(p.bpm), NOTE[p.key.pc] + (p.key.minor ? 'm' : ''), p.clips.length].join(' | ')).join('\n') : 'Проектов нет.';
  }
  if (x.q === 'project') {
    const p = x.id ? (d.projects || []).find((q) => q.id === x.id && !q.deleted) : d.studio;
    return p ? studioContext(p) : x.id ? 'Проекта с таким id нет.' : 'Открытого проекта нет: откройте студию или укажите id из запроса projects.';
  }
  return 'Неизвестный запрос.';
}
