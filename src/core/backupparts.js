// Резервная копия по частям: что сохранить и что загрузить — выбирает человек. Без DOM.
// Части: settings — настройки приложения и инструментов (оформление, цель недели, напоминания, звуки, пресеты…);
// songs — песни, их метки и жанры (settings.lib), проекты студии, по желанию — их файлы (записи, табы, ноты: backup.js);
// profile — профиль и статистика (все занятия); reading — план чтения и отметки прочитанного;
// calendar — события и сет-листы, типы событий.
// Формат — прежний JSON (version: 1) с полем parts; копии без parts (прежние) содержат всё.
import { pickSettings, mergeSettings } from './settingssync.js';
export const PARTS = ['settings', 'songs', 'profile', 'reading', 'calendar'];

// Поля settings, которые принадлежат другим частям
const OWN = { songs: ['lib'], profile: ['profile', 'leagueSeen', 'helpSeen', 'helpOff'], reading: ['bible'], calendar: ['cal'] };
const OWNED = new Set(Object.values(OWN).flat());
// Служебное этого устройства — не переносится никогда
const LOCAL = new Set(['configured', 'sealed', 'updatedAt', 'folder', '__at', '__sig']); // __at/__sig — время правки ключей для синхронизации (settingssync.js)

const clone = (o) => JSON.parse(JSON.stringify(o));
const byId = (x, y) => {
  const m = new Map();
  [...(x || []), ...(y || [])].forEach((it) => {
    if (!it || !it.id) return;
    const c = m.get(it.id);
    if (!c || (it.updatedAt || 0) > (c.updatedAt || 0)) m.set(it.id, it);
  });
  return [...m.values()];
};
// списки по id: свои остаются, новые добавляются (метки, типы событий, свои планы)
const unionById = (a = [], b = []) => [...a, ...b.filter((x) => x && !a.some((y) => y.id === x.id || (y.name && y.name === x.name)))];

// Сколько чего в состоянии (для подписей в выборе)
export function partCounts(state) {
  const live = (l) => (l || []).filter((x) => !x.deleted).length;
  const b = (state.settings && state.settings.bible) || {};
  return { songs: live(state.songs), profile: live(state.sessions), reading: Object.keys(b.read || {}).length, calendar: live(state.events), settings: 1 };
}

// Какие части есть в копии
export function partsOf(p) {
  if (!p || typeof p !== 'object') return [];
  if (Array.isArray(p.parts)) return PARTS.filter((k) => p.parts.includes(k));
  const s = p.settings || {}, has = [];
  if (Object.keys(s).some((k) => !OWNED.has(k) && !LOCAL.has(k))) has.push('settings');
  if ((p.songs || []).length || s.lib) has.push('songs');
  if ((p.sessions || []).length || s.profile) has.push('profile');
  if (s.bible) has.push('reading');
  if ((p.events || []).length || s.cal) has.push('calendar');
  return has;
}

// Собрать копию из выбранных частей. tools — настройки инструментов этого устройства (practice.v1.tools)
// sync: обмен между своими устройствами — часть «settings» идёт не целиком, а отдельным полем sset (слияние по ключам со
// временем правки, settingssync.js); прежние версии этого поля не знают и настройки не трогают
export function pickParts(state, parts, { tools = null, sync = false } = {}) {
  const wantSet = sync && parts.includes('settings');
  if (sync) parts = parts.filter((k) => k !== 'settings');
  const on = new Set(parts), S = state.settings || {}, out = { version: 1, parts: PARTS.filter((k) => on.has(k)), songs: [], sessions: [], settings: {}, updatedAt: state.updatedAt || 0 };
  if (on.has('settings')) {
    Object.keys(S).forEach((k) => { if (!OWNED.has(k) && !LOCAL.has(k)) out.settings[k] = S[k]; });
    if (tools) out.tools = tools;
  }
  Object.entries(OWN).forEach(([part, keys]) => { if (on.has(part)) keys.forEach((k) => { if (S[k] != null) out.settings[k] = S[k]; }); });
  if (on.has('songs')) out.songs = state.songs || [];
  if (on.has('songs') && state.projects) out.projects = state.projects; // проекты студии — вместе с песнями
  if (on.has('profile')) out.sessions = state.sessions || [];
  if (on.has('calendar') && state.events) out.events = state.events;
  out.settings.updatedAt = S.updatedAt || 0;
  if (wantSet) out.sset = pickSettings(S);
  return clone(out);
}

// Загрузить выбранные части копии p в состояние → новое состояние. Ничего не удаляется: песни, занятия и события
// объединяются (по id побеждает более свежая запись), метки и свои планы добавляются; настройки и профиль — из копии
// Профиль при синхронизации (fresh): пустой не затирает заполненный; у обоих есть время правки — побеждает свежий;
// время правки только у одного — он и свежее (правлен после обновления); иначе — как раньше, из пришедших данных
// «Пустой» — ни имени, ни инструментов, ни часов И стартовый уровень: профессионал без имени — не пустой (2026-11-30: пустой «новичок» нового компьютера затёр профиль профессионала везде)
const blankProfile = (x) => !x || (!x.name && !(x.instruments || []).length && !(x.priorHours > 0) && (!x.level || x.level === 'amateur' || x.level === 'beginner'));
// Профиль, который с регистрации никто не правил (время правки = время создания)
const untouched = (x) => !!(x && x.createdAt && x.at === x.createdAt);
function takeProfile(mine, theirs, adopt = false, mineLive = false) {
  if (blankProfile(theirs) && !blankProfile(mine) && !(theirs && theirs.createdAt && theirs.at > theirs.createdAt)) return false; // осознанная правка (после регистрации) — не «пустой»
  // мой профиль с регистрации не правился и создан позже чужого настоящего — чужой
  if (!adopt && untouched(mine) && theirs && theirs.createdAt && theirs.createdAt < mine.createdAt && !blankProfile(theirs)) return true;
  // чужой профиль создан на более новой установке и после регистрации не правился, а у меня есть занятия и профиль постарше — мой
  if (!adopt && mineLive && mine && mine.createdAt && untouched(theirs) && theirs.createdAt > mine.createdAt) return false;
  if (adopt && !blankProfile(theirs)) return true; // новое пустое устройство: профиль (уровень, часы, режим) — с рабочего
  if (mine && mine.at && theirs.at) return theirs.at > mine.at;
  if (mine && mine.at) return false;
  return true;
}

// opts.fresh — синхронизация двух живых устройств: профиль берётся только более свежий (копию человек выбирает сам)
// opts.mirror — зависимое устройство (роль follow): песни, события, чтение, настройки и профиль — как у главного (заменяются), занятия — объединяются
export function applyParts(state, p, parts, { fresh = false, now = Date.now(), mirror: wantMirror = false } = {}) {
  const withSet = fresh && parts.includes('settings') && p.sset && typeof p.sset === 'object';
  if (fresh) parts = parts.filter((k) => k !== 'settings'); // при синхронизации настройки — только слиянием по ключам (ниже)
  const on = new Set(parts.filter((k) => partsOf(p).includes(k))), out = clone(state), S = out.settings, P = p.settings || {};
  // новое пустое устройство (ни песен, ни занятий) рядом с рабочим: берёт профиль и настройки целиком, а не спорит по времени правки
  const adopt = fresh && !(state.sessions || []).some((x) => !x.deleted) && !(state.songs || []).some((x) => !x.deleted) && ((p.sessions || []).some((x) => !x.deleted) || (p.songs || []).some((x) => !x.deleted));
  // и наоборот: у них пусто, а у меня рабочее — стартовые профиль и настройки пустого устройства мои не затирают
  const live = (l) => (l || []).some((x) => !x.deleted), mine = live(state.sessions) || live(state.songs), theirs = live(p.sessions) || live(p.songs);
  const ignoreTheirs = fresh && mine && !theirs;
  const mirror = fresh && wantMirror && !ignoreTheirs; // пустой главный не стирает рабочее зависимое
  if (on.has('settings')) Object.keys(P).forEach((k) => { if (!OWNED.has(k) && !LOCAL.has(k)) S[k] = clone(P[k]); });
  if (on.has('songs')) {
    out.songs = mirror ? clone(p.songs || []) : byId(out.songs, p.songs);
    if (mirror) out.projects = clone(p.projects || []); else if (p.projects) out.projects = byId(out.projects, p.projects);
    if (mirror) S.lib = clone(P.lib || {}); else if (P.lib) {
      S.lib = S.lib || {};
      Object.keys(P.lib).forEach((k) => { S.lib[k] = Array.isArray(P.lib[k]) ? unionById(S.lib[k], P.lib[k]) : P.lib[k]; });
    }
  }
  if (on.has('profile')) {
    out.sessions = byId(out.sessions, p.sessions);
    if (P.profile && (mirror || !fresh || (!ignoreTheirs && takeProfile(S.profile, P.profile, adopt, mine)))) S.profile = clone(P.profile);
    // инструкции инструментов (help.js): отмечено на любом устройстве — отмечено везде; выключено на любом — выключено
    if (P.helpSeen && typeof P.helpSeen === 'object') S.helpSeen = { ...P.helpSeen, ...(S.helpSeen && typeof S.helpSeen === 'object' ? S.helpSeen : {}) };
    if (P.helpOff) S.helpOff = true;
    if (P.leagueSeen != null) S.leagueSeen = Math.max(+S.leagueSeen || 0, +P.leagueSeen || 0) || P.leagueSeen;
  }
  if (on.has('reading') && P.bible && mirror) S.bible = clone(P.bible);
  else if (on.has('reading') && P.bible) {
    const a = S.bible || {}, b = P.bible, read = { ...(a.read || {}) };
    Object.entries(b.read || {}).forEach(([k, ts]) => { read[k] = Math.max(read[k] || 0, +ts || 1); });
    S.bible = { ...a, read, custom: unionById(a.custom, b.custom), ...(b.plan ? { plan: b.plan, start: b.start } : {}), pos: a.pos || b.pos || null };
    if (a.marks || b.marks) S.bible.marks = [...(a.marks || []), ...(b.marks || []).filter((x) => x && !(a.marks || []).some((y) => y.id === x.id || (y.code === x.code && y.ch === x.ch && y.v === x.v)))]; // закладки стихов (biblemarks.js): по id и месту
  }
  if (on.has('calendar')) {
    if (mirror) { out.events = clone(p.events || []); if (P.cal) S.cal = clone(P.cal); }
    else if (p.events) out.events = byId(out.events, p.events);
    if (P.cal && !mirror) S.cal = { ...(S.cal || {}), ...P.cal, kinds: unionById((S.cal || {}).kinds, P.cal.kinds) };
  }
  if (withSet && !ignoreTheirs && mergeSettings(S, p.sset, now, { adopt: adopt || mirror }).length) S.updatedAt = Math.max(S.updatedAt || 0, now); // иначе store.merge счёл бы настройки старыми
  S.updatedAt = Math.max(S.updatedAt || 0, P.updatedAt || 0);
  out.updatedAt = Math.max(out.updatedAt || 0, p.updatedAt || 0);
  return out;
}

// Настройки инструментов из копии поверх своих (разделы целиком — из копии)
export function mergeTools(mine, theirs) {
  const out = { ...(mine || {}) };
  if (theirs && typeof theirs === 'object') Object.keys(theirs).forEach((k) => { if (theirs[k] && typeof theirs[k] === 'object') out[k] = theirs[k]; });
  return out;
}
