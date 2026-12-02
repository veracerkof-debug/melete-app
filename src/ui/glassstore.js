// Кэш карт преломления между запусками: IndexedDB `melete.glassmaps` (docs/glass/00-concept.md, «Преломление 5»).
// Запись: { k: ключ карты (с версией алгоритма), disp: Blob PNG, spec: Blob PNG, scale, bytes, t }. До ~12 МБ, давние вытесняются.
// База открывается лениво, только когда стекло с преломлением включено и нужна первая карта. Любая ошибка хранилища —
// запись в журнал и расчёт заново: кэш — удобство, не условие (правило 3, 15).
import { log } from '../core/log.js';
import { storePlan, STORE_MAX } from './glassutil.js';

const DB = 'melete.glassmaps', ST = 'maps';
let dbp = null, dead = false, puts = 0;
const fail = (what, e) => { if (!dead) log('glass', 'кэш карт (IndexedDB): ' + what + ' — ' + ((e && (e.message || e.name)) || e) + '; считаем заново', 'w'); dead = true; };

function open() {
  if (dead) return Promise.resolve(null);
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    let rq; try { if (typeof indexedDB === 'undefined') { fail('нет IndexedDB'); return res(null); } rq = indexedDB.open(DB, 1); } catch (e) { fail('не открыть', e); return res(null); }
    rq.onupgradeneeded = () => { try { rq.result.createObjectStore(ST, { keyPath: 'k' }); } catch (e) { fail('схема', e); } };
    rq.onsuccess = () => { const db = rq.result; db.onversionchange = () => { db.close(); dbp = null; }; res(db); };
    rq.onerror = () => { fail('открытие', rq.error); res(null); };
    rq.onblocked = () => { fail('открытие заблокировано'); res(null); };
  });
  return dbp;
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function storeGet(k) {
  const db = await open(); if (!db) return null;
  try {
    const rec = await req(db.transaction(ST, 'readonly').objectStore(ST).get(k));
    if (!rec || !(rec.disp instanceof Blob) || !(rec.spec instanceof Blob)) return null;
    try { db.transaction(ST, 'readwrite').objectStore(ST).put({ ...rec, t: Date.now() }); } catch { /* освежить метку не вышло — не страшно */ }
    return rec;
  } catch (e) { fail('чтение', e); return null; }
}
export async function storePut(k, disp, spec, scale) {
  const db = await open(); if (!db) return;
  try {
    await req(db.transaction(ST, 'readwrite').objectStore(ST).put({ k, disp, spec, scale, bytes: disp.size + spec.size, t: Date.now() }));
    if (++puts % 6 === 1) await storeTrim(db);
  } catch (e) { fail('запись', e); }
}
export async function storeTrim(db0) {
  const db = db0 || await open(); if (!db) return;
  try {
    const all = await req(db.transaction(ST, 'readonly').objectStore(ST).getAll());
    const drop = storePlan(all.map((r) => ({ k: r.k, bytes: r.bytes || 0, t: r.t || 0 })), STORE_MAX);
    if (!drop.length) return;
    const os = db.transaction(ST, 'readwrite').objectStore(ST);
    drop.forEach((k) => os.delete(k));
    log('glass', 'кэш карт: убрано ' + drop.length + ' давних/старых из ' + all.length);
  } catch (e) { fail('чистка', e); }
}
export function storeClose() { const p = dbp; dbp = null; if (p) p.then((db) => { try { db && db.close(); } catch { /* уже закрыта */ } }); }
