// Подключение устройств — чистая логика (слово автора 29.11.2026: подключение взаимное, роли — после подключения, с
// подтверждением; одно устройство — одна карточка). Без DOM и памяти: sync.js и экран «Устройства» зовут эти функции.
//   • дубли: одно физическое устройство = одна запись. Ключ — постоянный id устройства (did), у исходящих — отпечаток
//     сертификата (fp). Новое сопряжение заменяет старую запись, старые дубли разовой «уборкой» сливаются в самую свежую;
//   • рукопожатие: pending → (принимающая сторона предлагает роль: offer) → подключившийся принимает / отказывается;
//   • «обратный канал»: адрес, отпечаток и одноразовый код возврата — данные, проверяются как недоверенные.
import { isPrivateHost } from './netinfo.js';
import { ROLES, PENDING, roleOf } from './roles.js';

export const DAY = 86400000;
export const STALE_FAILS = 5; // столько неудач подряд, и сутки без обмена — «адрес устарел»
export const SLOW_MS = 6 * 3600000; // после STALE_FAILS неудач фон стучится раз в шесть часов
export const OFFER_TTL = 7 * DAY; // предложение, на которое не ответили, забывается

// Имена по умолчанию не различают устройства — по ним старые записи не склеиваются
const GENERIC = /^\s*(телефон|phone|telefon|android|компьютер|computer|kompyuter|pc|пк)\s*$/i;

// Записи принявшей стороны (peers: ключ → запись) без дублей. Ключ тождества — did; у записей без did (до 29.11.2026) —
// имя, если оно не «Телефон»/«Компьютер». Остаётся самая свежая (at), при равенстве — та, у которой есть did.
// → { peers, removed: [ключи] }
export function tidyPeers(peers) {
  const src = peers && typeof peers === 'object' ? peers : {}, groups = new Map(), out = {}, removed = [];
  for (const [key, p] of Object.entries(src)) {
    if (!p || typeof p !== 'object') { removed.push(key); continue; }
    const id = p.did ? 'd:' + p.did : p.name && !GENERIC.test(p.name) ? 'n:' + String(p.name).toLowerCase() : '';
    if (!id) { out[key] = p; continue; }
    const g = groups.get(id) || [];
    g.push([key, p]); groups.set(id, g);
  }
  for (const g of groups.values()) {
    g.sort((a, b) => (b[1].at || 0) - (a[1].at || 0) || (b[1].did ? 1 : 0) - (a[1].did ? 1 : 0));
    out[g[0][0]] = g[0][1];
    for (const [k] of g.slice(1)) removed.push(k);
  }
  const ordered = {}; // порядок вставки как был
  for (const k of Object.keys(src)) if (out[k]) ordered[k] = out[k];
  return { peers: ordered, removed };
}

// Исходящие записи (melete.sync: pc, devs[адрес]) без дублей по отпечатку: из двух с одним fp остаётся свежая
// (last, потом since). Если тот же fp у pc — запись в devs лишняя. → { ls, changed }
export function tidyOut(ls) {
  const m = ls && typeof ls === 'object' ? ls : {}, devs = { ...(m.devs || {}) };
  let changed = false;
  const stamp = (e) => Math.max(e.last || 0, e.since || 0);
  const pcFp = m.pc && m.pc.fp ? m.pc.fp : '';
  const byFp = new Map();
  for (const [addr, d] of Object.entries(devs)) {
    if (!d || typeof d !== 'object') { delete devs[addr]; changed = true; continue; }
    if (!d.fp) continue;
    if (pcFp && d.fp === pcFp) { delete devs[addr]; changed = true; continue; }
    const prev = byFp.get(d.fp);
    if (!prev) { byFp.set(d.fp, addr); continue; }
    const drop = stamp(devs[prev]) >= stamp(d) ? addr : prev;
    delete devs[drop]; changed = true;
    byFp.set(d.fp, drop === addr ? prev : addr);
  }
  return { ls: changed ? { ...m, devs } : m, changed };
}

// Адрес устарел: пять неудач подряд и больше суток без обмена
export function isStale(e, now = Date.now()) {
  if (!e) return false;
  return (e.fails || 0) >= STALE_FAILS && now - Math.max(e.last || 0, e.since || 0) > DAY;
}
// Пора ли фону стучаться реже: после STALE_FAILS неудач — раз в шесть часов (0 — как обычно)
export const slowDown = (fails) => (fails >= STALE_FAILS ? SLOW_MS : 0);

// Сведения об обратном канале из запроса /back — недоверенные: только сеть своего Wi-Fi, порт, отпечаток 64 hex, код 6 цифр
export function validBack(b) {
  if (!b || typeof b !== 'object') return null;
  const ips = (Array.isArray(b.ips) ? b.ips : []).map(String).filter((x) => /^\d{1,3}(\.\d{1,3}){3}$/.test(x) && isPrivateHost(x)).slice(0, 4);
  const port = Number(b.port), fp = String(b.fp || '').toLowerCase(), code = String(b.code || '').replace(/\D/g, '');
  if (!ips.length || !Number.isInteger(port) || port < 1024 || port > 65535 || !/^[0-9a-f]{64}$/.test(fp) || code.length !== 6) return null;
  const name = String(b.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60);
  const id = String(b.id || '').replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 64), ref = String(b.ref || '').replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 64);
  return { ips, port, fp, code, name, id, ref };
}

/* ---------- состояние рукопожатия ---------- */

// Принявшая сторона (запись peers[ключ]): 'decide' — выбрать права; 'offered' — предложила, ждёт ответа;
// 'active' — роль выдана; 'change' — роль выдана, предложена другая
export function inState(p) {
  if (!p) return 'none';
  const has = p.offer && ROLES.includes(p.offer);
  if (roleOf(p) !== PENDING) return has ? 'change' : 'active';
  return has ? 'offered' : 'decide';
}
// Подключившаяся сторона (запись pc/devs): 'waiting' — права ещё не выбраны там; 'answer' — предложение пришло,
// нужен ответ; 'active'; 'change' — пришло предложение сменить роль
export function outState(d) {
  if (!d) return 'none';
  const offer = d.myOffer && ROLES.includes(d.myOffer) ? d.myOffer : '';
  if (roleOf(d) === PENDING) return offer ? 'answer' : 'waiting';
  return offer && offer !== roleOf(d) ? 'change' : 'active';
}

// Применить ответ подключившегося к записи принявшей стороны (мутирует p). Роль берётся только из СВОЕГО предложения
// (offer), а не из запроса. → { ok, role, gone }: gone — отказ при первом подключении, запись надо забыть
export function applyAnswer(p, accept, now = Date.now()) {
  if (!p) return { ok: false, role: '', gone: false };
  const o = p.offer;
  if (!o || !ROLES.includes(o)) return { ok: false, role: roleOf(p), gone: false };
  if (p.offerAt && now - p.offerAt > OFFER_TTL) { delete p.offer; delete p.offerAt; return { ok: false, role: roleOf(p), gone: false }; }
  if (accept === true) { p.role = o; delete p.offer; delete p.offerAt; return { ok: true, role: o, gone: false }; }
  if (roleOf(p) === PENDING) return { ok: true, role: PENDING, gone: true };
  delete p.offer; delete p.offerAt; // отказ от смены роли — остаётся прежняя
  return { ok: true, role: roleOf(p), gone: false };
}

// Записи принявшей стороны, у которых нужен выбор прав
export const needDecision = (peers) => Object.entries(peers || {}).filter(([, p]) => inState(p) === 'decide').map(([key, p]) => ({ key, ...p }));
