// Поиск номера Стронга по размеченным модулям — обход по книгам частями (13.12.2026).
// Модули — SQLite целиком в памяти движка; обход идёт по книгам с уступкой потока между ними (экран не замирает),
// каждый модуль открывается по очереди и закрывается (память не копится), есть прогресс и отмена. Без указателя:
// отбор по книге одним запросом LIKE, точная проверка — в strong.js. Сбой книги или модуля не обрывает остальных.
import { createTally, booksFor, preOf } from './strong.js';

// Уступить поток (экран перерисуется, касания пройдут)
export const tick = () => new Promise((r) => setTimeout(r, 0));

// sources — [{ id, title, orig, open: async () => модуль с strongHits(code, n), books?: {код: глав}, prefix?: 'G'|'H' }]
// q — { pre, n } из parseQuery; opts: { onProgress({done,total,src,code,tally}), signal, log, keep }
// → { tally, failed: [{ src, error }], ms, cancelled }
export async function scanStrong(sources, q, opts = {}) {
  const { onProgress, signal, log = () => {}, keep, yieldFn = tick } = opts;
  const tally = createTally(q, { keep }), failed = [], t0 = Date.now();
  const codesOf = (src) => booksFor(q.pre).filter((c) => !src.books || src.books[c]);
  const total = sources.reduce((n, s) => n + (s.books ? codesOf(s).length : booksFor(q.pre).length), 0);
  let done = 0, cancelled = false;
  for (const src of sources) {
    if (signal && signal.aborted) { cancelled = true; break; }
    let mod;
    const ts = Date.now();
    try { mod = await src.open(); } catch (e) { failed.push({ src: src.id, error: e }); log(src, 'открытие', Date.now() - ts, e); continue; }
    try {
      for (const code of codesOf({ ...src, books: src.books || mod.books })) {
        if (signal && signal.aborted) { cancelled = true; break; }
        const tb = Date.now();
        try {
          const pre = preOf(code, mod.prefix || src.prefix || '');
          mod.strongHits(code, q.n).forEach((r) => tally.add(src.id, code, r.c, r.v, r.t, pre, { isOrig: !!(src.orig || mod.orig) }));
        } catch (e) { failed.push({ src: src.id, code, error: e }); log(src, 'книга ' + code, Date.now() - tb, e); }
        done++;
        if (onProgress) onProgress({ done, total, src: src.id, code, tally });
        await yieldFn();
      }
    } finally { if (src.close) { try { src.close(mod); } catch { /* закрытие не должно ронять поиск */ } } }
    if (cancelled) break;
  }
  return { tally, failed, ms: Date.now() - t0, cancelled };
}
