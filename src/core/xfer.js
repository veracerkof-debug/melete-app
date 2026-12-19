// Обмен файлами между сопряжёнными устройствами (14.12.2026, «телефон ↔ компьютер»): протокол «предложение → подтверждение →
// куски». Чистые функции и состояние приёма — без DOM и сети (сеть — xsend.js у отправителя, xin.js у получателя).
//
//   отправитель                                   получатель (сервер: компьютер или телефон с приёмом)
//   POST /melete/v1/x/offer { offer }        →    проверка ключа и роли (own, receive), список проверяется и чистится
//                                            ←    { oid, state: 'wait' }           — человек видит окно «Принять?»
//   GET  /melete/v1/x/state?oid=             ←    { state, got: [байт по файлам], have: [номера, что уже есть] }
//   POST /melete/v1/x/put { oid, i, off, b64 } → кусок файла i с байта off (не больше XCHUNK)
//                                            ←    { got } | { done: true } | { got, order: true } | { stop: состояние }
//   POST /melete/v1/x/cancel { oid }          →    отмена с любой стороны
//
// Возобновление: получатель помнит, сколько байт каждого файла пришло (`got`); после обрыва отправитель спрашивает состояние
// и продолжает с этого байта. Ничего не принимается без «Принять» на стороне получателя и ничего — от несопряжённых (ключ и
// роль проверяет sync.js: handleRequest до этого модуля). Имена файлов чистятся (`safeName`): без пути, управляющих знаков,
// знаков смены направления текста и зарезервированных имён Windows.

export const XV = 1;
export const XCHUNK = 2 << 20; // кусок — 2 МБ, как у синхронизации (sync.js: CHUNK)
export const MAX_ITEMS = 50; // файлов в одном предложении
export const MAX_FILE = 4 * 1024 ** 3; // 4 ГБ на файл
export const MAX_TOTAL = 8 * 1024 ** 3; // 8 ГБ на предложение
export const WAIT_MS = 10 * 60e3; // ответа человека ждём 10 минут
export const IDLE_MS = 30 * 60e3; // принятое без новых кусков 30 минут — забывается вместе с недособранным
export const KEEP_MS = 60 * 60e3; // законченное помнится час (отправитель может спросить итог)
export const PENDING_MAX = 3; // не больше трёх неотвеченных предложений от одного устройства
export const RETRY_MS = [1000, 3000, 8000]; // паузы повторов куска при обрыве
export const KINDS = ['audio', 'tab', 'midi', 'daw', 'melete'];
// Сведения о файле, которые можно передать вместе с ним (остальное получатель не берёт)
const X_FIELDS = { fmt: /^[a-z0-9]{1,12}$/, ext: /^[a-z0-9]{1,8}$/i, det: /^[a-z0-9]{1,12}$/, tool: /^[a-z]{1,12}$/ };

// Имя файла, безопасное для любой файловой системы и для показа: только имя (без папок), без управляющих знаков и
// знаков направления текста (ими подменяют видимое расширение: «song‮3pm.exe»), без <>:"|?* и точек по краям, не
// зарезервированное в Windows (CON, NUL, COM1…), не длиннее 120 знаков (расширение сохраняется). Пустое — fallback.
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;
export function safeName(name, fallback = 'file') {
  let s = String(name == null ? '' : name);
  try { s = s.normalize('NFC'); } catch { /* старый движок — как есть */ }
  s = s.split(/[\\/]/).pop();
  s = s.replace(/[\u0000-\u001f\u007f-\u009f؜​-‏‪-‮⁦-⁩﻿]/g, '');
  s = s.replace(/[<>:"|?*]/g, '_').replace(/\s+/g, ' ').trim().replace(/^[.\s]+/, '').replace(/[.\s]+$/, '');
  if (RESERVED.test(s)) s = '_' + s;
  if (s.length > 120) {
    const m = /(\.[A-Za-z0-9]{1,8})$/.exec(s), ext = m ? m[1] : '';
    s = s.slice(0, 120 - ext.length).trimEnd() + ext;
  }
  return s || fallback;
}

// Одинаковые имена в одной отправке различаются: «a.mp3», «a (2).mp3»
export function uniqueNames(names) {
  const seen = new Set();
  return names.map((n) => {
    let v = n, k = 2;
    const m = /^(.*?)(\.[^.]{1,8})?$/.exec(n), base = m[1], ext = m[2] || '';
    while (seen.has(v.toLowerCase())) v = base + ' (' + k++ + ')' + ext;
    seen.add(v.toLowerCase());
    return v;
  });
}

const extOf = (n) => ((/\.([A-Za-z0-9]{1,8})$/.exec(String(n || '')) || [])[1] || '').toLowerCase();
const AUDIO = ['wav', 'mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'aif', 'aiff', 'wma', 'amr', 'mp4', 'webm', 'mov', 'mkv', '3gp'];
const VIDEO = ['mp4', 'webm', 'mov', 'mkv', '3gp'];
const SCORE = ['gp', 'gpx', 'gp3', 'gp4', 'gp5', 'gp7', 'mxl', 'musicxml', 'xml', 'cap', 'capx', 'txt', 'tab', 'cho', 'chopro', 'crd'];
// Что это за файл для Melete (по имени и типу): { kind, fmt?, ext?, video? } или null — такой файл Melete не принимает
export function classify(name, type = '') {
  const e = extOf(name), ty = String(type || '').toLowerCase();
  if (e === 'melete') return { kind: 'melete' };
  if (e === 'mid' || e === 'midi' || ty === 'audio/midi' || ty === 'audio/x-midi') return { kind: 'midi' };
  if (e === 'als' || e === 'rpp' || e === 'flp') return { kind: 'daw', fmt: e };
  if (e === 'pdf' || ty === 'application/pdf') return { kind: 'tab', fmt: 'pdf', ext: 'pdf' };
  if (SCORE.includes(e)) return { kind: 'tab', fmt: 'score', ext: e };
  if (/^video\//.test(ty) || VIDEO.includes(e)) return { kind: 'audio', video: true };
  if (/^audio\//.test(ty) || AUDIO.includes(e)) return { kind: 'audio' };
  return null;
}

const MIME = /^[a-z0-9][a-z0-9.+-]{0,40}\/[a-z0-9][a-z0-9.+-]{0,80}$/i;
const REF = /^[A-Za-z0-9_-]{1,64}$/;
const int = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : -1);

// Строка предложения для провода (у отправителя): { name, size, type, kind, ref?, x? } — без содержимого
export function wireItem(it) {
  const w = { name: safeName(it.name), size: int(it.size), type: MIME.test(it.type || '') ? it.type : '', kind: it.kind };
  if (it.ref && REF.test(it.ref)) w.ref = it.ref;
  const x = {};
  for (const [k, re] of Object.entries(X_FIELDS)) if (it.x && typeof it.x[k] === 'string' && re.test(it.x[k])) x[k] = it.x[k];
  if (it.x && Number.isFinite(it.x.dur) && it.x.dur >= 0 && it.x.dur < 1e6) x.dur = it.x.dur;
  if (it.x && it.x.video === true) x.video = true;
  if (Object.keys(x).length) w.x = x;
  return w;
}

// Предложение целиком у отправителя: имена различаются, размеры и виды проверены. → { v, items, total } или бросает Error(код)
export function makeOffer(items) {
  if (!Array.isArray(items) || !items.length) throw new Error('empty');
  if (items.length > MAX_ITEMS) throw new Error('many');
  const names = uniqueNames(items.map((it) => safeName(it.name)));
  const list = items.map((it, i) => wireItem({ ...it, name: names[i] }));
  if (list.some((w) => w.size < 0 || w.size > MAX_FILE)) throw new Error('size');
  if (list.some((w) => !KINDS.includes(w.kind))) throw new Error('type');
  const total = list.reduce((a, w) => a + w.size, 0);
  if (total > MAX_TOTAL) throw new Error('size');
  return { v: XV, items: list, total };
}

// Предложение у получателя (данные недоверенные): → чистый список файлов или null. Вид проверяется по имени: пакет
// .melete — только с таким расширением; вид, которого нет в KINDS, определяется заново по имени и типу или файл отвергается
export function validOffer(raw) {
  const o = raw && typeof raw === 'object' ? raw : null;
  if (!o || !Array.isArray(o.items) || !o.items.length || o.items.length > MAX_ITEMS) return null;
  const out = [];
  let total = 0;
  for (const it of o.items) {
    if (!it || typeof it !== 'object') return null;
    const size = int(it.size);
    if (size < 0 || size > MAX_FILE) return null;
    const type = typeof it.type === 'string' && MIME.test(it.type) ? it.type : '';
    const w = wireItem({ ...it, type, size });
    const byName = classify(w.name, type) || (w.x && w.x.ext ? classify('x.' + w.x.ext, type) : null);
    let kind = KINDS.includes(it.kind) ? it.kind : byName && byName.kind;
    if (kind === 'melete' && extOf(w.name) !== 'melete') kind = byName && byName.kind !== 'melete' ? byName.kind : null;
    if (!kind) return null;
    total += size;
    out.push({ ...w, kind });
  }
  if (total > MAX_TOTAL) return null;
  const names = uniqueNames(out.map((w) => w.name));
  return out.map((w, i) => ({ ...w, name: names[i], i }));
}

// Сколько всего и сколько дошло. files: [{ size, got }] → { done, total, pct }
export function progressOf(files) {
  const total = files.reduce((a, f) => a + (f.size || 0), 0), done = files.reduce((a, f) => a + Math.min(f.size || 0, f.got || 0), 0);
  return { done, total, pct: total ? Math.min(100, Math.floor((done / total) * 100)) : files.length ? 100 : 0 };
}
// Сколько кусков у файла (пустой — один пустой кусок, чтобы получатель отметил его готовым)
export const chunksOf = (size, chunk = XCHUNK) => Math.max(1, Math.ceil(size / chunk));
export const retryDelay = (tries) => RETRY_MS[Math.min(Math.max(0, tries), RETRY_MS.length - 1)];
// base64 для кусков в JSON (как sync.js: b64; свой — чтобы модуль оставался без зависимостей)
export const b64 = {
  from(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  to(str) { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
};
const newOid = (rnd = Math.random) => { let s = ''; while (s.length < 16) s += Math.floor(rnd() * 16).toString(16); return s; };

// Состояние приёма на получателе (в памяти: после перезапуска отправитель предложит заново, уже пришедшее — «уже есть»).
// Предложение: { oid, key, from, items: [{ i, name, size, type, kind, ref?, x?, got, st }], state, at, touched }
// state: wait → accepted | declined | cancel | expired; accepted → done (все файлы пришли или уже были) | cancel | expired
// st файла: wait | have (уже есть у получателя) | recv | done | fail
export function createInbox({ now = Date.now, rnd = Math.random } = {}) {
  const offers = new Map(), subs = new Set(), parts = new Map(); // parts: oid:i → [Blob]
  const emit = (o) => subs.forEach((fn) => { try { fn(o); } catch (e) { (globalThis.reportError || console.error)(e); } });
  const drop = (o) => o.items.forEach((it) => parts.delete(o.oid + ':' + it.i));
  const live = (o) => o.state === 'wait' || o.state === 'accepted';
  const finished = (o) => o.items.every((it) => it.st === 'done' || it.st === 'have' || it.st === 'fail');
  const snap = (o) => ({ oid: o.oid, key: o.key, from: o.from, state: o.state, at: o.at, items: o.items.map((it) => ({ ...it })) });

  function sweep() {
    const t = now();
    for (const o of offers.values()) {
      if (o.state === 'wait' && t - o.at > WAIT_MS) { o.state = 'expired'; o.touched = t; emit(snap(o)); }
      else if (o.state === 'accepted' && t - o.touched > IDLE_MS) { o.state = 'expired'; drop(o); o.touched = t; emit(snap(o)); }
      else if (!live(o) && t - o.touched > KEEP_MS) { drop(o); offers.delete(o.oid); }
    }
  }
  const mine = (oid, key) => { const o = offers.get(String(oid || '')); return o && o.key === key ? o : null; };

  return {
    sweep,
    get(oid) { const o = offers.get(oid); return o ? snap(o) : null; },
    list() { sweep(); return [...offers.values()].map(snap); },
    pending() { sweep(); return [...offers.values()].filter((o) => o.state === 'wait').map(snap); },
    // Новое предложение от устройства key (имя from — для окна). → { oid } | { error: 'offer' | 'many' }
    add(key, from, raw) {
      sweep();
      const items = validOffer(raw);
      if (!items) return { error: 'offer' };
      if ([...offers.values()].filter((o) => o.key === key && o.state === 'wait').length >= PENDING_MAX) return { error: 'many' };
      let oid = newOid(rnd);
      while (offers.has(oid)) oid = newOid(rnd);
      const t = now(), o = { oid, key, from: String(from || '').slice(0, 60), items: items.map((it) => ({ ...it, got: 0, st: 'wait' })), state: 'wait', at: t, touched: t };
      offers.set(oid, o);
      emit(snap(o));
      return { oid };
    },
    // Ответ человека. has(item) → true, если такой файл уже есть (его не передают). → снимок или null
    answer(oid, accept, has = () => false) {
      sweep();
      const o = offers.get(oid);
      if (!o || o.state !== 'wait') return null;
      o.touched = now();
      if (!accept) o.state = 'declined';
      else {
        o.state = 'accepted';
        o.items.forEach((it) => { if (has(it)) { it.st = 'have'; it.got = it.size; } });
        if (finished(o)) o.state = 'done';
      }
      emit(snap(o));
      return snap(o);
    },
    // Для отправителя: { state, got, have } или null (нет такого или не его)
    status(oid, key) {
      sweep();
      const o = mine(oid, key);
      return o ? { state: o.state, got: o.items.map((it) => it.got), have: o.items.filter((it) => it.st === 'have').map((it) => it.i), fail: o.items.filter((it) => it.st === 'fail').map((it) => it.i) } : null;
    },
    // Кусок файла. → { got } | { got, order: true } | { done: true, item, blob } (файл собран — сохранить) | { done: true, have } |
    // { stop: состояние } | { gone: true } | { error: 'item' | 'size' }
    chunk(oid, key, i, off, u8) {
      sweep();
      const o = mine(oid, key);
      if (!o) return { gone: true };
      if (o.state !== 'accepted') return { stop: o.state };
      const it = o.items[i];
      if (!it || !Number.isInteger(i)) return { error: 'item' };
      if (it.st === 'done' || it.st === 'have') return { done: true, have: it.st === 'have' };
      if (it.st === 'fail') return { stop: 'fail' };
      if (off !== it.got) return { got: it.got, order: true }; // прерванная передача — с какого байта продолжить
      const n = u8 ? u8.length : 0;
      if (it.got + n > it.size) { it.st = 'fail'; parts.delete(oid + ':' + i); o.touched = now(); emit(snap(o)); return { error: 'size' }; }
      if (n) { const k = oid + ':' + i; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(new Blob([u8])); }
      it.got += n; it.st = 'recv'; o.touched = now();
      if (it.got < it.size) { emit(snap(o)); return { got: it.got }; }
      const blob = new Blob(parts.get(oid + ':' + i) || [], { type: it.type || '' });
      parts.delete(oid + ':' + i);
      it.st = 'done';
      return { done: true, item: { ...it }, blob };
    },
    // Файл сохранён (ok) или нет — отметить; когда все готовы, предложение закончено
    settle(oid, i, ok) {
      const o = offers.get(oid);
      if (!o || !o.items[i]) return;
      if (!ok) o.items[i].st = 'fail';
      if (o.state === 'accepted' && finished(o)) o.state = 'done';
      o.touched = now();
      emit(snap(o));
    },
    // Отмена: отправитель (key) или сам получатель (key не задан)
    cancel(oid, key) {
      const o = key === undefined ? offers.get(oid) : mine(oid, key);
      if (!o || !live(o)) return false;
      o.state = 'cancel'; o.touched = now(); drop(o); emit(snap(o));
      return true;
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
