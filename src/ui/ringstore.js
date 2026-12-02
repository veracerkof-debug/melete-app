// Хранилище готовых колец кромки между запусками (Стекло 7): IndexedDB `melete.glassrings`, ключ = ringKey (в нём версия алгоритма и обоев),
// значение = PNG-blob. Кольца по обоям квантуются по положению (ringmath.js: QPOS), поэтому набор конечен: со второго запуска кольца берутся
// отсюда без расчёта. Любая ошибка (нет IndexedDB, приватный режим, квота) — запись в журнал один раз и работа без хранилища: расчёт заново.
// Лимит — STORE_MAX байт; вытесняются кольца старых версий, потом давние. Запись пакетом, не чаще раза в 2 с, не во время прокрутки.
import { log } from '../core/log.js';
import { RING_VER } from './ringmath.js';

export const STORE_MAX = 6 * 1024 * 1024;
const DB = 'melete.glassrings', OS = 'r';
let dbp = null, bad = '', pending = new Map(), flushT = 0, bytesNow = -1;

function open() {
  if (bad) return Promise.resolve(null);
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') { bad = 'нет IndexedDB'; return res(null); }
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore(OS, { keyPath: 'k' }); } catch { /* уже */ } };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => { bad = 'не открылось: ' + ((rq.error && rq.error.name) || '?'); log('glass', 'кольца: хранилище ' + bad + '; без него (расчёт заново)', 'w'); res(null); };
      rq.onblocked = () => { bad = 'заблокировано'; res(null); };
    } catch (e) { bad = String((e && e.message) || e); log('glass', 'кольца: хранилище недоступно — ' + bad, 'w'); res(null); }
  });
  return dbp;
}
const wrap = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });

// Достать кольцо; null — нет (или хранилище недоступно)
export async function ringGet(k) {
  try {
    const db = await open(); if (!db) return null;
    const row = await wrap(db.transaction(OS, 'readonly').objectStore(OS).get(k));
    return row && row.b instanceof Blob ? row.b : null;
  } catch (e) { return null; }
}
// Отложенная запись (пакетом)
export function ringPut(k, blob) {
  if (bad || !blob) return;
  pending.set(k, blob);
  if (!flushT) flushT = setTimeout(flush, 2000);
}
async function flush() {
  flushT = 0;
  const rows = [...pending]; pending = new Map();
  if (!rows.length) return;
  try {
    const db = await open(); if (!db) return;
    const tx = db.transaction(OS, 'readwrite'), os = tx.objectStore(OS), t = Date.now();
    for (const [k, b] of rows) os.put({ k, b, t, n: b.size });
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('прервано')); });
    bytesNow = -1; trim(db);
  } catch (e) { const n = (e && e.name) || String(e); if (n === 'QuotaExceededError') { bad = 'квота'; } log('glass', 'кольца: запись в хранилище не удалась — ' + n + (bad ? '; хранилище выключено до перезапуска' : ''), 'w'); }
}
// Не больше STORE_MAX: старые версии (ключ r<N>: другой N), затем самые давние
async function trim(db) {
  try {
    const all = await wrap(db.transaction(OS, 'readonly').objectStore(OS).getAll());
    let sum = all.reduce((s, r) => s + (r.n || 0), 0); bytesNow = sum;
    if (sum <= STORE_MAX) return;
    const mine = (r) => r.k.startsWith('r' + RING_VER + ':') ? 1 : 0; // старые версии — первыми, потом самые давние
    const order = all.slice().sort((x, y) => mine(x) - mine(y) || x.t - y.t);
    const tx = db.transaction(OS, 'readwrite'), os = tx.objectStore(OS); let drop = 0;
    for (const r of order) { if (sum <= STORE_MAX * 0.8) break; os.delete(r.k); sum -= r.n || 0; drop++; }
    bytesNow = sum;
    log('glass', 'кольца: хранилище почищено, удалено ' + drop + ', осталось ' + Math.round(sum / 1024) + ' КБ');
  } catch { /* не страшно */ }
}
export const ringStoreInfo = () => ({ bad, bytes: bytesNow, pending: pending.size });
