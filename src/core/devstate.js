// Состояние карточки устройства — чистая логика без DOM и сети (слово автора 29.11.2026: «непонятно какое устройство, как
// подключено, в сети ли оно»). Экран «Устройства» (screens/devices.js) даёт сюда факты — последний обмен, итог быстрой
// проверки /hello, состояние рукопожатия прав — и получает одну строку: цветная точка и слова.
//   online  (зелёная)  «В сети · Wi-Fi 192.168.1.101»;
//   offline (серая)    «Не в сети · был 5 мин назад»;
//   waiting (жёлтая)   «Ждёт решения» (права ещё не выданы или не приняты);
//   error   (красная)  «Ошибка связи» (ключ, отпечаток, адрес устарел).
// Ничего не опрашивает: проверка /hello — дело экрана (только известные адреса, таймаут 2 с, без перебора сети).
import { roleOf } from './roles.js';

export const LIVE_MS = 45 * 1000; // обмен или проверка не старше — «в сети»
export const PROBE_EVERY = 15 * 1000; // как часто экран перепроверяет, пока открыт
export const PROBE_TIMEOUT = 2000; // быстрая проверка: больше не ждём
export const POLL_HOT = 5 * 1000; // опрос предложения роли, пока ждём решения и открыт экран
export const HOT_WINDOW = 10 * 60 * 1000; // сколько после подключения опрашивать часто и без экрана
// Причины ошибки связи, при которых устройство «красное» (просто «нет ответа» — это «не в сети», не ошибка)
export const HARD = ['key', 'pin', 'tls', 'repair', 'addr', 'off'];

const PC_RE = /(^|[\s_-])(пк|pc|компьютер|windows|linux|desktop|computer|laptop|ноутбук|macbook|imac)/i;
const TAB_RE = /(планшет|tablet|\btab\b|ipad|sm-[xt]\d|mediapad|matepad|pad\b)/i;
// Тип устройства по названию: 'pc' | 'tablet' | 'phone'
export function kindOfDevice(name) {
  const n = String(name || '');
  if (PC_RE.test(n)) return 'pc';
  if (TAB_RE.test(n)) return 'tablet';
  return 'phone';
}
export const isPhoneLike = (name) => kindOfDevice(name) !== 'pc';

// Модель из строки user agent: «Mozilla/5.0 (Linux; Android 14; SM-A145F) …» → «SM-A145F». Нет модели — ''
export function modelFromUA(ua) {
  const m = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?\s*[;)]/.exec(String(ua || ''));
  const s = m ? m[1].trim() : '';
  return s && !/^(K|Android|Linux|wv|mobile)$/i.test(s) ? s.slice(0, 40) : '';
}

// Адрес без схемы и порта: https://192.168.1.101:53329 → 192.168.1.101
export const ipOf = (addr) => { const m = /(\d{1,3}(?:\.\d{1,3}){3})/.exec(String(addr || '')); return m ? m[1] : ''; };
const lan = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip || '');

// Когда в последний раз что-то получилось (обмен, ответ на проверку, запрос от устройства)
export const lastGood = ({ last = 0, okAt = 0, lastSeen = 0, probe = null } = {}) => Math.max(last || 0, okAt || 0, lastSeen || 0, probe && probe.ok ? probe.at || 0 : 0);

// Состояние карточки. Вход:
//   status — { id, reason } из statusOf (последний обмен и ошибка);  probe — { at, ok, reason } последней быстрой проверки | null;
//   istate / ostate — рукопожатие прав (pairflow.js inState / outState);  stale — адрес устарел;
//   last, okAt, lastSeen — времена; addr — известный адрес; direct — есть ли адрес, который можно проверить сами.
// → { id: 'online'|'offline'|'waiting'|'error', dot: 'green'|'gray'|'yellow'|'red', why, ip, at }
export function liveState({ status = { id: 'new' }, probe = null, istate = '', ostate = '', stale = false, last = 0, okAt = 0, lastSeen = 0, addr = '', direct = true, now = Date.now() } = {}) {
  const ip = ipOf(addr), at = lastGood({ last, okAt, lastSeen, probe });
  if (['decide', 'offered', 'change'].includes(istate) || ['waiting', 'answer', 'change'].includes(ostate)) return { id: 'waiting', dot: 'yellow', why: '', ip, at };
  if (stale) return { id: 'error', dot: 'red', why: 'stale', ip, at };
  const fresh = probe && now - (probe.at || 0) <= LIVE_MS;
  if (fresh && probe.ok) return { id: 'online', dot: 'green', why: '', ip, at };
  if (fresh && !probe.ok && HARD.includes(probe.reason)) return { id: 'error', dot: 'red', why: probe.reason, ip, at };
  if (status.id === 'down' && HARD.includes(status.reason) && !(fresh && probe.ok)) return { id: 'error', dot: 'red', why: status.reason, ip, at };
  if (lastSeen && now - lastSeen <= LIVE_MS * 2) return { id: 'online', dot: 'green', why: '', ip, at }; // оно само недавно обращалось сюда
  if (okAt && now - okAt <= LIVE_MS && !(probe && !probe.ok && probe.at > okAt)) return { id: 'online', dot: 'green', why: '', ip, at };
  if (!probe && direct && !at) return { id: 'offline', dot: 'gray', why: 'check', ip, at }; // ещё не проверяли
  return { id: 'offline', dot: 'gray', why: '', ip, at };
}

// Роль человеческим словом и тон таблетки: { id, tone } — id 'pending' | 'own' | …; tone: 'warn' | 'own' | 'calm'
export function rolePill({ entry, istate = '', ostate = '', incoming = false } = {}) {
  if (['decide', 'offered'].includes(istate) || ['waiting', 'answer'].includes(ostate)) return { id: 'pending', tone: 'warn' };
  const r = roleOf(entry);
  if (r === 'pending') return { id: 'pending', tone: 'warn' };
  return { id: r, tone: r === 'own' ? 'own' : 'calm', incoming };
}

// Что показать в строке синхронизации: { kind: 'never' | 'done', at, songs, sessions }
export function syncLine({ syn = null, last = 0, out = true } = {}) {
  if (!out) return { kind: 'none' };
  const at = (syn && syn.at) || last || 0;
  if (!at) return { kind: 'never' };
  return { kind: 'done', at, songs: syn && Number.isFinite(syn.songs) ? syn.songs : -1, sessions: syn && Number.isFinite(syn.sessions) ? syn.sessions : -1 };
}

// Направление связи — для шторки: 'both' (друг к другу), 'out' (это устройство подключилось к нему), 'in' (оно к этому, ответного канала нет)
export function direction({ out = false, hasPeer = false } = {}) {
  if (out && hasPeer) return 'both';
  return out ? 'out' : 'in';
}

// Ожидание решения, по карточке: что показать вверху экрана. → [{ kind, id }]; порядок: сначала то, что ждёт ответа этого человека
// d: { id, istate, ostate }
export function pendingCards(list) {
  const out = [];
  for (const d of list || []) {
    if (d.ostate === 'answer' || d.ostate === 'change') out.push({ kind: 'answer', id: d.id });
    else if (d.istate === 'decide') out.push({ kind: 'decide', id: d.id });
  }
  for (const d of list || []) {
    if (d.ostate === 'waiting') out.push({ kind: 'waiting', id: d.id });
    else if (d.istate === 'offered' || d.istate === 'change') out.push({ kind: 'offered', id: d.id });
  }
  return out;
}

// Сколько ждать до следующего опроса предложения: часто, пока подключение свежее и права не выданы; иначе спокойно
export function pollGap({ hot = false, since = 0, now = Date.now(), screen = false } = {}) {
  if (!hot) return 10 * 60 * 1000;
  if (screen || now - (since || 0) < HOT_WINDOW) return POLL_HOT;
  return 55 * 1000;
}

// Строка про лицо предложения: предложение стареет сутками (OFFER_TTL в pairflow.js) — отсюда только проверка «ещё свежее»
export const offerFresh = (at, ttl, now = Date.now()) => !at || now - at <= ttl;
