// Сцена группы (слово автора 14.12.2026): лидер листает сет-лист — у всей группы на телефонах та же песня; у всех видно
// название, аккорды, темп, размер и тональность; правка сет-листа (порядок, тональность, темп) доходит до всех; барабанщик
// жмёт ▶ — клик идёт в темпе лидера. Чистая логика без DOM и сети: что лидер шлёт, как участник это проверяет и применяет.
// Сеть — bandsync.js (тот же канал сопряжённых устройств «Команды», `POST /melete/v1/live`), экран — сцена (screens/stage.js).
//
// Модель: источник правды один — лидер (устройство, где ведут «Команду» и включено «Вести сцену»). Он шлёт ПОЛНОЕ состояние
// при каждом переходе и раз в 2 с (сердцебиение): потерянный пакет ничего не ломает, следующий всё исправит. Участник ничего
// не досчитывает сам: находит у себя тот же сет-лист и те же песни по общей ссылке (`from || id`, как пакеты `.melete`,
// share.js), открывает сцену на той же песне и переписывает пункту темп, тональность и сдвиг. Своё (каподастр, пэд,
// минусовка, размер шрифта, заметки) у участника остаётся его.
import { clampBpm } from './stage.js';

export const LIVE_V = 1;
export const BEAT_MS = 2000; // сердцебиение лидера
export const LOST_MS = 8000; // столько без вестей — «нет связи с лидером» (песня на экране остаётся)
export const REQ_MS = 6000; // просьба участника перейти к песне ждёт ответа лидера столько, потом участник снова за лидером
export const NEED_GAP_MS = 30000; // повторная отправка сет-листа одному участнику — не чаще
const MAX_ITEMS = 200, STR = 120;

const str = (v, n = STR) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : '');
const int = (v, lo, hi) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
export const refOf = (x) => (x ? x.from || x.id : '');
const timeOf = (s) => { const m = s && s.metro; const n = m && Math.round(+m.num || 0), d = m && Math.round(+m.den || 0); return n > 0 && d > 0 ? n + '/' + d : str(s && s.time, 8); };

// Состояние лидера для отправки. ev — событие (сет-лист), entries — пункты по порядку (setEntries), i — текущий,
// itemOf — функция пункта (stage.js: itemOf с файлами), meta: { sid, seq, name }
export function liveOf({ ev, entries, i, itemOf, sid, seq, name = '', at = Date.now() }) {
  const items = (entries || []).slice(0, MAX_ITEMS).map((s) => {
    if (s.extra) return { ref: 'x:' + s.id, title: str(s.title), extra: s.extra };
    const it = itemOf(ev, s) || {};
    return { ref: refOf(s), title: str(s.title), artist: str(s.artist, 60), key: it.key || null, kpick: it.kpick || null, tr: it.trUser || 0, bpm: it.bpm || 0, click: !!it.click, time: timeOf(s) || null };
  });
  const j = Math.max(0, Math.min(items.length - 1, Math.round(+i || 0)));
  return { v: LIVE_V, sid: str(sid, 24), seq: Math.max(0, Math.round(+seq || 0)), at, name: str(name, 40), set: { ref: refOf(ev), title: str(ev && ev.title) }, items, i: items.length ? j : -1 };
}

// Подпись состояния без счётчика и времени: изменилось — шлём сразу, нет — ждём сердцебиения
export const liveSig = (p) => JSON.stringify([p.set, p.items, p.i]);

// Пришедшее по сети — проверить и обрезать (не доверять: это чужое устройство). Негодное — null
export function normLive(j) {
  if (!j || typeof j !== 'object' || j.v !== LIVE_V) return null;
  const sid = str(j.sid, 24), seq = int(j.seq, 0, 1e12);
  if (!sid || seq == null) return null;
  if (j.end === true) return { v: LIVE_V, sid, seq, end: true, name: str(j.name, 40) };
  const set = j.set && typeof j.set === 'object' ? { ref: str(j.set.ref), title: str(j.set.title) } : null;
  if (!set || !set.ref || !Array.isArray(j.items)) return null;
  const items = j.items.slice(0, MAX_ITEMS).map((x) => (x && typeof x === 'object' ? {
    ref: str(x.ref), title: str(x.title), artist: str(x.artist, 60), extra: x.extra === 'bible' || x.extra === 'note' ? x.extra : null,
    key: str(x.key, 8) || null, kpick: str(x.kpick, 8) || null, tr: int(x.tr, -6, 6) || 0, bpm: x.bpm ? clampBpm(+x.bpm) : 0, click: !!x.click, time: str(x.time, 8) || null,
  } : null)).filter((x) => x && x.ref);
  const i = items.length ? int(j.i, 0, items.length - 1) : -1;
  return { v: LIVE_V, sid, seq, at: int(j.at, 0, 1e15) || 0, name: str(j.name, 40), set, items, i: i == null ? 0 : i };
}

// Новое ли это состояние: другой сеанс лидера (перезапуск) — да; тот же — только с бóльшим счётчиком (опоздавший пакет — нет)
export const newer = (prev, p) => !prev || prev.sid !== p.sid || p.seq > prev.seq;

// Где это у участника. state — практика (songs, events), p — состояние лидера (normLive).
// → { ev: событие | null, idx: номер пункта у участника | -1, missing: [ref], order: [id] | null (порядок лидера, если отличается),
//     patches: [{ id, patch }] (темп, тональность, сдвиг — то, что расходится), cur: пункт лидера }
export function planFollow(state, p) {
  const live = (x) => x && !x.deleted;
  const ev = (state.events || []).find((e) => live(e) && (e.from === p.set.ref || e.id === p.set.ref)) || null;
  const cur = p.items[p.i] || null;
  if (!ev) return { ev: null, idx: -1, missing: p.items.filter((x) => !x.extra).map((x) => x.ref), order: null, patches: [], cur };
  const songs = (state.songs || []).filter(live);
  const extraIds = Object.keys(ev.items || {});
  const local = (x) => {
    if (x.extra) { const id = x.ref.slice(2); return extraIds.includes(id) ? id : null; }
    const inSet = (ev.songs || []).map((id) => songs.find((s) => s.id === id)).find((s) => s && (s.from === x.ref || s.id === x.ref));
    if (inSet) return inSet.id;
    const any = songs.find((s) => s.from === x.ref || s.id === x.ref);
    return any ? any.id : null;
  };
  const ids = p.items.map(local);
  const missing = p.items.filter((x, k) => !ids[k] && !x.extra).map((x) => x.ref);
  const want = ids.filter(Boolean);
  // порядок лидера — только когда у участника есть всё: иначе ждём пакета с сет-листом и ничего не выкидываем
  const order = !missing.length && want.length && JSON.stringify(want) !== JSON.stringify(ev.songs || []) ? want : null;
  const patches = [];
  p.items.forEach((x, k) => {
    const id = ids[k];
    if (!id || x.extra) return;
    const o = (ev.stage || {})[id] || {}, patch = {};
    if (x.bpm && +o.bpm !== x.bpm) patch.bpm = x.bpm;
    if ((o.key || null) !== (x.kpick || null)) patch.key = x.kpick || null;
    if ((Math.round(+o.tr || 0)) !== (x.tr || 0)) patch.tr = x.tr || null;
    if (x.click && o.click === false) patch.click = true; // лидер играет с кликом — у участника клик не выключен насовсем
    if (Object.keys(patch).length) patches.push({ id, patch });
  });
  const idx = cur && ids[p.i] ? want.indexOf(ids[p.i]) : -1;
  return { ev, idx, missing, order, patches, cur };
}

// Короткая строка о песне лидера для полосы на сцене участника: «Тональность G · 72 bpm · 6/8»
export function curLine(cur) {
  if (!cur || cur.extra) return '';
  return [cur.key || '', cur.bpm ? cur.bpm + ' bpm' : '', cur.time || ''].filter(Boolean).join(' · ');
}

// Состояние связи участника с лидером для полосы на сцене: 'off' (не следует) | 'lost' | 'wait' (просьба в пути) | 'on'
export function followState({ follow = true, lastAt = 0, req = null, now = Date.now() } = {}) {
  if (!follow) return 'off';
  if (!lastAt || now - lastAt > LOST_MS) return 'lost';
  if (req && now - req.at < REQ_MS) return 'wait';
  return 'on';
}

// Новый сеанс лидера: случайный id (перезапуск сцены — новый сеанс, счётчик с нуля)
export const newSid = (rnd = Math.random) => Math.floor(rnd() * 2 ** 48).toString(36);
