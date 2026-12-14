// Команда: устройства как экосистема (слово автора 13.12.2026). Чистая логика без DOM и сети — что команда получает,
// что уйдёт участнику сейчас, кто в сети и кого ждут, очередь доставки. Доставка — teamsync.js (тот же канал `/put`
// с `meta.sent`, что у «Отправить на устройство»), экраны — screens/team*.js.
//
// Модель (одна команда на устройство, один набор настроек для всех — решение 13.12.2026):
//   members[]  — участники: ссылка на УЖЕ существующую запись устройства (ref: 'pc' | 'dev:<адрес>', fp — отпечаток, чтобы
//                пережить смену адреса), своё имя в команде и роль в команде: member | control | view. «Моё устройство» в команду
//                не входит — оно в «Мои» и синхронизируется полностью (sync.js);
//   share      — что делится: dir 'lead' | 'all', cats (id категорий песен; 'none' — без категории), sets 'none'|'upcoming'|'all',
//                plan (расписание без песен), files (аудио и видео песен; по умолчанию выкл, только Wi-Fi), when 'now'|'launch'|'manual';
//   ledger     — что уже ДОШЛО до каждого участника: { ref: { songs:{id:метка}, sets, plan, files:{id:размер}, at } };
//   queue      — кому доставка не вышла: { ref: { since, at, tries, err } } (для повтора при следующем появлении).
// Очередь — не копия содержимого, а «журнал дошедшего»: что уйдёт, считается как разница между тем, что есть, и ledger. Поэтому
// повторная отправка идемпотентна (то же id и updatedAt не уходит дважды), сбой ничего не теряет, перезапуск ничего не ломает.
// Хранение: ключ `melete.team` (свой для устройства: ссылки на адреса и отпечатки этого устройства другим не нужны) — не в
// practice.v1, не в копии и не в синхронизации настроек. Личное (выученность, темп, метки, время занятий) не уходит никогда (share.js).
import { filesFor } from './share.js';
import { log } from './log.js';

export const TEAM_KEY = 'melete.team';
export const TEAM_ROLES = ['member', 'control', 'view'];
export const DIRS = ['lead', 'all'];
export const SETS = ['none', 'upcoming', 'all'];
export const WHENS = ['now', 'launch', 'manual'];
export const NONE = 'none'; // «Без категории» среди cats
const MAX_MEMBERS = 30, REF_MAX = 120, NAME_MAX = 40;

export const emptyShare = () => ({ dir: 'lead', cats: [], sets: 'upcoming', plan: false, files: false, when: 'manual' });
export const emptyTeam = () => ({ v: 1, name: '', members: [], share: emptyShare(), ledger: {}, queue: {}, live: false });

const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : '');
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const numMap = (m) => { const o = {}; for (const [k, v] of Object.entries(obj(m))) if (Number.isFinite(+v)) o[String(k).slice(0, 80)] = +v; return o; };

/* ---------- проверка и правка (всё приходит из памяти устройства: не доверять) ---------- */

export function normShare(x) {
  const d = emptyShare(), s = obj(x);
  return {
    dir: DIRS.includes(s.dir) ? s.dir : d.dir,
    cats: [...new Set((Array.isArray(s.cats) ? s.cats : []).map((c) => str(c, 40)).filter(Boolean))].slice(0, 60),
    sets: SETS.includes(s.sets) ? s.sets : d.sets,
    plan: s.plan === true, files: s.files === true,
    when: WHENS.includes(s.when) ? s.when : d.when,
  };
}
export function normTeam(raw) {
  const r = obj(raw), seen = new Set(), members = [];
  for (const m of Array.isArray(r.members) ? r.members : []) {
    const ref = str(m && m.ref, REF_MAX);
    if (!ref || seen.has(ref) || members.length >= MAX_MEMBERS) continue;
    seen.add(ref);
    members.push({ ref, fp: str(m.fp, 100), name: str(m.name, NAME_MAX), role: TEAM_ROLES.includes(m.role) ? m.role : 'member', at: Number.isFinite(+m.at) ? +m.at : 0 });
  }
  const ledger = {}, queue = {};
  for (const m of members) {
    const l = obj(obj(r.ledger)[m.ref]);
    ledger[m.ref] = { songs: numMap(l.songs), sets: numMap(l.sets), plan: numMap(l.plan), files: numMap(l.files), at: Number.isFinite(+l.at) ? +l.at : 0 };
    const q = obj(obj(r.queue)[m.ref]);
    if (q.since) queue[m.ref] = { since: +q.since || 0, at: +q.at || 0, tries: Math.max(0, Math.round(+q.tries || 0)), err: str(q.err, 40) };
  }
  // live — «Вести сцену» (14.12.2026, band.js): сцена этого устройства ведёт участников команды; по умолчанию выключено
  return { v: 1, name: str(r.name, NAME_MAX), members, share: normShare(r.share), ledger, queue, live: r.live === true };
}
export function setLive(team, on) { return normTeam({ ...team, live: on === true }); }

export function loadTeam(ls = globalThis.localStorage) {
  let raw = null;
  try { raw = ls && ls.getItem(TEAM_KEY); } catch (e) { log('team', 'память недоступна при чтении команды: ' + ((e && e.name) || e), 'w'); return emptyTeam(); }
  if (!raw) return emptyTeam();
  try { return normTeam(JSON.parse(raw)); } catch (e) {
    // порча записи: исходник откладывается рядом, команда начинается заново (ничего не теряется молча)
    try { ls.setItem(TEAM_KEY + '.bad', raw); } catch { /* места нет */ }
    log('team', 'запись команды повреждена (' + String((e && e.name) || e).slice(0, 40) + '), отложена в ' + TEAM_KEY + '.bad', 'w');
    return emptyTeam();
  }
}
export function saveTeam(team, ls = globalThis.localStorage) {
  try { ls.setItem(TEAM_KEY, JSON.stringify(normTeam(team))); return true; } catch (e) { log('team', 'команду не удалось сохранить: ' + String((e && e.name) || e).slice(0, 40), 'w'); return false; }
}

/* ---------- правки (возвращают новую команду) ---------- */

export function addMember(team, { ref, fp = '', name = '', role = 'member', now = Date.now() } = {}) {
  const r = str(ref, REF_MAX);
  if (!r || !TEAM_ROLES.includes(role)) return team;
  const rest = team.members.filter((m) => m.ref !== r);
  if (rest.length >= MAX_MEMBERS) return team;
  const old = team.members.find((m) => m.ref === r);
  return normTeam({ ...team, members: [...rest, { ref: r, fp: str(fp, 100) || (old && old.fp) || '', name: str(name, NAME_MAX), role, at: old ? old.at : now }] });
}
export function removeMember(team, ref) { return normTeam({ ...team, members: team.members.filter((m) => m.ref !== ref) }); }
export function setShare(team, patch) { return normTeam({ ...team, share: { ...team.share, ...obj(patch) } }); }
export function renameTeam(team, name) { return normTeam({ ...team, name }); }
export const memberOf = (team, ref) => team.members.find((m) => m.ref === ref) || null;
// «Сменился адрес» — запись устройства переехала, участник остаётся тем же: ссылка по отпечатку
export function rebind(team, ref, next) { return normTeam({ ...team, members: team.members.map((m) => (m.ref === ref ? { ...m, ref: next } : m)), ledger: renameKey(team.ledger, ref, next), queue: renameKey(team.queue, ref, next) }); }
const renameKey = (o, a, b) => { const x = { ...o }; if (a in x) { x[b] = x[a]; delete x[a]; } return x; };

/* ---------- что отбирается ---------- */

// Метка версии записи: по ней различается «уже ушло» и «изменилось с тех пор»
export const stamp = (x) => Math.max(1, Math.round(+x.updatedAt || +x.createdAt || +x.start || 1));
const live = (x) => !!x && !x.deleted;
const comes = (ev, now) => !!ev && ((ev.repeat && ev.repeat !== 'none' && (!ev.until || ev.until >= now)) || (+ev.end || +ev.start || 0) >= now);

// Метки песен для выбора: категории приложения (settings.lib.cats), теги без категории-предка (с 14.12.2026 песни метятся тегами)
// и «Без категории»; n — сколько живых песен. Тег, перенесённый из категории (`from`), считается за неё
const libOf = (state) => (state.settings && state.settings.lib) || {};
const tagsOf = (state) => (libOf(state).tags || []).filter((x) => x && x.id);
const songHas = (state, s, id) => {
  if (s.cat === id) return true;
  const tg = tagsOf(state);
  return (s.tags || []).some((tid) => tid === id || tg.some((x) => x.id === tid && x.from === id));
};
export function catChoices(state, noneName = '', isDemo = () => false) {
  const cats = (libOf(state).cats || []).filter((c) => c && c.id), tags = tagsOf(state).filter((x) => !x.from || !cats.some((c) => c.id === x.from));
  const songs = (state.songs || []).filter((s) => live(s) && !s.archived && !isDemo(s.id));
  const out = [...cats, ...tags].map((c) => ({ id: c.id, name: c.name || '', n: songs.filter((s) => songHas(state, s, c.id)).length, tag: !cats.includes(c) })).filter((c) => !c.tag || c.n > 0).map(({ tag, ...c }) => c); // пустые теги не предлагаются
  const ids = out.map((c) => c.id);
  out.push({ id: NONE, name: noneName, n: songs.filter((s) => !ids.some((id) => songHas(state, s, id))).length });
  return out;
}
// Песни выбранных меток (архивные, удалённые и демонстрационные не уходят)
export function pickSongs(state, share, isDemo = () => false) {
  const want = new Set(share.cats), all = catChoices(state, '', () => false).map((c) => c.id).filter((id) => id !== NONE);
  return (state.songs || []).filter((s) => {
    if (!live(s) || s.archived || isDemo(s.id)) return false;
    const mine = all.filter((id) => songHas(state, s, id));
    return mine.length ? mine.some((id) => want.has(id)) : want.has(NONE);
  });
}
// Сет-листы: события календаря с песнями. «Ближайшие» — не прошедшие (и повторяющиеся)
export function pickSets(state, share, now = Date.now(), isDemo = () => false) {
  if (share.sets === 'none') return [];
  return (state.events || []).filter((e) => live(e) && !isDemo(e.id) && Array.isArray(e.songs) && e.songs.length && (share.sets === 'all' || comes(e, now)));
}
// Расписание: ближайшие события без песен
export function pickPlan(state, share, now = Date.now(), isDemo = () => false) {
  if (!share.plan) return [];
  return (state.events || []).filter((e) => live(e) && !isDemo(e.id) && !(Array.isArray(e.songs) && e.songs.length) && comes(e, now));
}
// Песни сет-листа (все, из любых категорий: сет-лист без своих песен бесполезен); удалённые пропускаются
export const setSongs = (state, ev) => (ev.songs || []).map((id) => (state.songs || []).find((s) => s.id === id)).filter(live);

/* ---------- разница с тем, что уже дошло ---------- */

const fresh = (items, led) => items.filter((x) => !((led || {})[x.id] >= stamp(x)));

// Что уйдёт участнику сейчас. data: { state, files (записи с size/kind/songs), now, isDemo }.
// → { songs:[…], sets:[{ ev, songs }], plan:[…], files:[…], stamps:{songs,sets,plan,files}, counts, bytes, empty }
export function batchFor(team, ref, { state, files = [], now = Date.now(), isDemo = () => false } = {}) {
  const L = team.ledger[ref] || { songs: {}, sets: {}, plan: {}, files: {} }, share = team.share;
  const songs = fresh(pickSongs(state, share, isDemo), L.songs);
  const sets = fresh(pickSets(state, share, now, isDemo), L.sets).map((ev) => ({ ev, songs: setSongs(state, ev) }));
  const plan = fresh(pickPlan(state, share, now, isDemo), L.plan);
  // файлы: табы и ноты — всегда, у песен, что уходят; записи — только если включено «Аудио и видео»
  const ids = new Set([...pickSongs(state, share, isDemo).map((s) => s.id), ...pickSets(state, share, now, isDemo).flatMap((e) => setSongs(state, e).map((s) => s.id))]);
  const fl = filesFor(files, [...ids], { tabs: true, audio: share.files }).filter((r) => (L.files || {})[r.id] !== (r.size || (r.blob && r.blob.size) || 0));
  const bytes = songs.reduce((n, s) => n + 200 + String(s.notes || '').length, 0) + sets.length * 400 + plan.length * 300 + fl.reduce((n, r) => n + (r.size || (r.blob && r.blob.size) || 0), 0);
  const stamps = {
    songs: Object.fromEntries([...songs, ...sets.flatMap((x) => x.songs).filter((s) => !songs.includes(s) && !((L.songs || {})[s.id] >= stamp(s)))].map((s) => [s.id, stamp(s)])),
    sets: Object.fromEntries(sets.map((x) => [x.ev.id, stamp(x.ev)])),
    plan: Object.fromEntries(plan.map((e) => [e.id, stamp(e)])),
    files: Object.fromEntries(fl.map((r) => [r.id, r.size || (r.blob && r.blob.size) || 0])),
  };
  const counts = { songs: Object.keys(stamps.songs).length, sets: sets.length, plan: plan.length, files: fl.length };
  return { songs, sets, plan, files: fl, stamps, counts, bytes, empty: !counts.songs && !counts.sets && !counts.plan && !counts.files };
}
export const waitingOf = (b) => (b ? b.counts.songs + b.counts.sets + b.counts.plan : 0);
// Один сет-лист участнику, которому его не хватает на сцене группы (band.js: участник ответил «нет сет-листа»): уходит, даже если
// у команды «Сет-листы: нет» и журнал считает его дошедшим (участник мог удалить) — это ответ на просьбу его устройства, а не рассылка.
// Форма — как у batchFor, чтобы пакет собрал тот же packagesOf
export function setBatch(state, ev) {
  const songs = setSongs(state, ev);
  return {
    songs: [], sets: [{ ev, songs }], plan: [], files: [],
    stamps: { songs: Object.fromEntries(songs.map((s) => [s.id, stamp(s)])), sets: { [ev.id]: stamp(ev) }, plan: {}, files: {} },
    counts: { songs: songs.length, sets: 1, plan: 0, files: 0 }, bytes: songs.reduce((n, s) => n + 200 + String(s.notes || '').length, 400), empty: false,
  };
}
// «~N МБ»: меньше 0,1 — «< 0,1»
export function mbText(bytes) {
  const mb = bytes / 1048576;
  return mb < 0.1 ? '< 0,1' : mb < 10 ? String(Math.round(mb * 10) / 10).replace('.', ',') : String(Math.round(mb));
}

// Дошло: ledger получает метки того, что БЫЛО отправлено (а не того, что стало за время отправки): правка в пути уйдёт в следующий раз
export function markDelivered(team, ref, batch, now = Date.now()) {
  const L = team.ledger[ref] || {};
  const next = { songs: { ...L.songs, ...batch.stamps.songs }, sets: { ...L.sets, ...batch.stamps.sets }, plan: { ...L.plan, ...batch.stamps.plan }, files: { ...L.files, ...batch.stamps.files }, at: now };
  const queue = { ...team.queue }; delete queue[ref];
  return normTeam({ ...team, ledger: { ...team.ledger, [ref]: next }, queue });
}
// Не дошло: участник остаётся в очереди; содержимое не копируется (его пересчитает следующая попытка)
export function markFailed(team, ref, reason, now = Date.now()) {
  const q = team.queue[ref] || { since: now, tries: 0 };
  return normTeam({ ...team, queue: { ...team.queue, [ref]: { since: q.since || now, at: now, tries: (q.tries || 0) + 1, err: reason || 'unreachable' } } });
}
// Пауза до следующей попытки по очереди: 1, 2, 5, 15, 30, 60 минут
export const BACKOFF = [1, 2, 5, 15, 30, 60];
export const backoff = (tries) => BACKOFF[Math.min(Math.max(0, tries - 1), BACKOFF.length - 1)] * 60000;
export const retryDue = (q, now = Date.now()) => !q || !q.tries || now - q.at >= backoff(q.tries);

/* ---------- состояние участника ---------- */

// → { id: 'online' | 'offline' | 'norole' | 'passive' | 'gone', waiting }
//   device — запись устройства (или null: пропала), online — по проверке связи, canSend — роль устройства допускает отправку
export function memberState({ member, device, online = false, canSend = false, waiting = 0 } = {}) {
  if (!device) return { id: 'gone', waiting: 0 };
  if (!member || member.role !== 'member') return { id: 'passive', waiting: 0 };
  if (!canSend) return { id: 'norole', waiting };
  return { id: online ? 'online' : 'offline', waiting };
}
// Сводка команды: 'empty' (нет участников-получателей) | 'wait' (кто-то ждёт) | 'ok'
export function teamStatus(states) {
  const rec = states.filter((s) => s.id !== 'passive' && s.id !== 'gone');
  const waiting = rec.filter((s) => s.waiting > 0).length;
  if (!rec.length) return { id: 'empty', waiting: 0 };
  return { id: waiting ? 'wait' : 'ok', waiting };
}
// Направление для участника: «Все вместе» работает только с устройством, где у нас роль «Моё устройство» (полная синхронизация,
// sync.js); чужим людям данные идут только в одну сторону
export const effectiveDir = (share, role) => (share.dir === 'all' && role === 'own' ? 'all' : 'lead');

// Сводка получателя: «Песни: Церковь · Сет-листы · Расписание» (tr — функция перевода: tm.sum.*)
export function summaryLine(share, catNames, tr) {
  const out = [];
  if (share.cats.length) out.push(tr('tm.sum.songs', { cats: catNames.filter(Boolean).join(', ') }));
  if (share.sets === 'upcoming') out.push(tr('tm.sum.setsUp')); else if (share.sets === 'all') out.push(tr('tm.sum.setsAll'));
  if (share.plan) out.push(tr('tm.sum.plan'));
  if (share.files) out.push(tr('tm.sum.files'));
  return out.length ? out.join(' · ') : tr('tm.sum.nothing');
}

/* ---------- пакеты: стабильный id (одинаковое содержимое — одинаковый id) ---------- */

export function pkgId(kind, parts) {
  let h = 2166136261;
  const s = kind + '|' + [...parts].sort().join(',');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 'team-' + kind + '-' + h.toString(36);
}
// Принятые пакеты на стороне получателя (последние 200): повторный пакет с тем же id не применяется второй раз
export const IN_KEY = 'melete.team.in', IN_MAX = 200;
export const hasIn = (list, id) => Array.isArray(list) && list.includes(id);
export const rememberIn = (list, id) => [...(Array.isArray(list) ? list.filter((x) => x !== id) : []), id].slice(-IN_MAX);

/* ---------- разбивка на пакеты ---------- */

const fileSongsOf = (r) => r.songs || (r.songId ? [r.songId] : []);
// Из того, что уйдёт (batchFor), — пакеты `.melete`: один с песнями и расписанием, по одному на сет-лист (в нём — его песни).
// У каждого пакета свои метки: дошёл один — он больше не повторяется, даже если следующий не дошёл.
// → [{ kind: 'songs'|'set', id, songs, set, plan, files, stamps }]
export function packagesOf(batch, state) {
  const out = [], used = new Set(), bySong = new Map((state.songs || []).map((s) => [s.id, s]));
  const take = (ids) => batch.files.filter((r) => !used.has(r.id) && fileSongsOf(r).some((id) => ids.has(id))).map((r) => { used.add(r.id); return r; });
  const sz = (r) => r.size || (r.blob && r.blob.size) || 0;
  const mkId = (kind, p) => pkgId(kind, [...p.songs.map((s) => s.id + ':' + stamp(s)), ...(p.set ? [p.set.id + ':' + stamp(p.set)] : []), ...p.plan.map((e) => e.id + ':' + stamp(e)), ...p.files.map((r) => r.id + ':' + sz(r))]);
  const stampsOf = (p, songs) => ({
    songs: Object.fromEntries(songs.map((s) => [s.id, stamp(s)])), sets: p.set ? { [p.set.id]: stamp(p.set) } : {},
    plan: Object.fromEntries(p.plan.map((e) => [e.id, stamp(e)])), files: Object.fromEntries(p.files.map((r) => [r.id, sz(r)])),
  });
  const mainSongs = new Set(batch.songs.map((s) => s.id));
  const files = take(mainSongs);
  const setIds = new Set(batch.sets.flatMap((x) => x.songs.map((s) => s.id)));
  // файлы, которые изменились при неизменных песнях: песня едет вместе с ними (по ней файл привяжется у получателя)
  const orphan = batch.files.filter((r) => !used.has(r.id) && !fileSongsOf(r).some((id) => setIds.has(id)));
  const extra = [...new Set(orphan.flatMap(fileSongsOf))].map((id) => bySong.get(id)).filter((s) => s && !mainSongs.has(s.id));
  if (orphan.length) orphan.forEach((r) => { used.add(r.id); files.push(r); });
  if (batch.songs.length || batch.plan.length || files.length) {
    const p = { kind: 'songs', songs: [...batch.songs, ...extra], set: null, plan: batch.plan, files };
    out.push({ ...p, id: mkId('songs', p), stamps: stampsOf(p, batch.songs) });
  }
  for (const x of batch.sets) {
    const ids = new Set(x.songs.map((s) => s.id)), p = { kind: 'set', songs: x.songs, set: x.ev, plan: [], files: take(ids) };
    const fresh = x.songs.filter((s) => batch.stamps.songs[s.id] != null);
    out.push({ ...p, id: mkId('set', p), stamps: stampsOf(p, fresh) });
  }
  return out;
}
