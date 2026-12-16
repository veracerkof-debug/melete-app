// Темп и тональность по аудиофайлу: декодирование сразу в 22 050 Гц, смешение в моно, анализ в отдельном потоке.
// Всё на устройстве; файл никуда не отправляется и, если выбран только для анализа, не сохраняется.
import { analyze, SR } from '../music/analyze.js';
import { decodeLogged } from '../audio/decode.js';
import { log } from './log.js';

// Большой файл: тональности хватает 4 минут из середины (так читает и модель), а раскодировать целиком час звука —
// сотни мегабайт в памяти телефона. Поэтому у wav и mp3 режется нужный кусок по байтам, остальные форматы раскодируются
// как есть, но не больше BIG_MAX (дальше — отказ «слишком большой», а не зависание и вылет)
export const MID_SEC = 240, MID_FROM = 24 * 1024 * 1024, BIG_MAX = 150 * 1024 * 1024;
const tag4 = (u, o) => String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]);
export async function midSlice(blob, dur = 0, sec = MID_SEC, pos = 0.5) { // pos: 0…1 — где в файле брать кусок (0,5 — середина)
  const head = new Uint8Array(await blob.slice(0, 65536).arrayBuffer()), dv = new DataView(head.buffer);
  if (head.length > 44 && tag4(head, 0) === 'RIFF' && tag4(head, 8) === 'WAVE') {
    let o = 12, fmt = null, off = 0, len = 0;
    while (o + 8 <= head.length) {
      const id = tag4(head, o), sz = dv.getUint32(o + 4, true);
      if (id === 'fmt ' && o + 8 + sz <= head.length) fmt = head.slice(o + 8, o + 8 + sz);
      if (id === 'data') { off = o + 8; len = sz; break; }
      o += 8 + sz + (sz & 1);
    }
    if (!fmt || fmt.length < 16 || !off) return null;
    const f = new DataView(fmt.buffer), align = f.getUint16(12, true), rate = f.getUint32(8, true);
    if (!align || !rate) return null;
    len = Math.min(len || blob.size, blob.size - off); // длина в заголовке могла остаться нулевой (запись оборвана) или «бесконечной»
    const want = Math.floor((rate * sec) / align) * align;
    if (len <= want) return null;
    const start = off + Math.floor(((len - want) * pos) / align) * align, pad = fmt.length & 1;
    const hdr = new Uint8Array(12 + 8 + fmt.length + pad + 8), h = new DataView(hdr.buffer), put = (o2, t) => { for (let i = 0; i < 4; i++) hdr[o2 + i] = t.charCodeAt(i); };
    put(0, 'RIFF'); h.setUint32(4, hdr.length - 8 + want, true); put(8, 'WAVE'); put(12, 'fmt '); h.setUint32(16, fmt.length, true); hdr.set(fmt, 20);
    put(20 + fmt.length + pad, 'data'); h.setUint32(24 + fmt.length + pad, want, true);
    return new Blob([hdr, blob.slice(start, start + want)], { type: 'audio/wav' });
  }
  const id3 = tag4(head, 0).startsWith('ID3'), sync = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
  if ((id3 || sync) && dur > sec * 1.5) {
    const a = id3 ? 10 + ((head[6] & 127) << 21 | (head[7] & 127) << 14 | (head[8] & 127) << 7 | (head[9] & 127)) + ((head[5] & 16) ? 10 : 0) : 0;
    const total = blob.size - a, want = Math.floor((total * sec) / dur);
    if (want <= 0 || want >= total) return null;
    const start = a + Math.floor((total - want) * pos);
    return blob.slice(start, start + want, 'audio/mpeg'); // начало посреди кадра: декодер сам находит первый целый кадр
  }
  return null;
}

// Запись → моно 22 050 Гц (Float32Array); общее с разбором моделями (src/audio/mir.js).
// mid: { dur } — нужна только тональность: у большого файла берётся кусок из середины (см. выше)
// range: { from, sec, dur } — анализировать только отрывок записи (с from секунды, sec секунд): большой файл режется по байтам,
// маленький раскодируется и режется по времени (слово автора 12.12.2026: тональность — по выбранному отрывку)
export async function decodeMono(blob, { mid = null, range = null } = {}) {
  const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!C) throw Object.assign(new Error('decode'), { reason: 'unsupported' });
  let src = blob, cut = null;
  if (range && range.dur > 0 && blob.size > MID_FROM) {
    const sec = Math.max(10, Math.min(MID_SEC, range.sec || 90)), pos = Math.max(0, Math.min(1, (range.from || 0) / Math.max(1, range.dur - sec)));
    try { const m = await midSlice(blob, range.dur, sec, pos); if (m) src = m; } catch (e) { log('mir', 'отрывок не вырезан: ' + (e && e.message || e), 'w'); }
    if (src === blob && blob.size > BIG_MAX) throw Object.assign(new Error('decode'), { reason: 'toobig' });
  } else if (range) cut = range;
  else if (mid && blob.size > MID_FROM) {
    try { const m = await midSlice(blob, mid.dur || 0); if (m) src = m; } catch (e) { log('mir', 'кусок из середины не вырезан: ' + (e && e.message || e), 'w'); }
    if (src === blob && blob.size > BIG_MAX) throw Object.assign(new Error('decode'), { reason: 'toobig' });
  }
  const buf = await src.arrayBuffer();
  let ab;
  try { ab = await decodeLogged(new C(1, 1, SR), buf, 'разбор записи'); }
  catch { throw Object.assign(new Error('decode'), { reason: 'format' }); }
  const n = ab.length, x = new Float32Array(n), ch = ab.numberOfChannels;
  for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / ch; }
  if (cut) { const a = Math.max(0, Math.floor((cut.from || 0) * SR)), b = Math.min(n, a + Math.floor((cut.sec || 90) * SR)); if (b - a > SR * 5) return x.slice(a, b); }
  return x;
}

// Воркер разбора; signal — отмена (воркер останавливается, обещание отклоняется AbortError): шторка закрыта — считать дальше незачем
const inWorker = (x, signal) => new Promise((res, rej) => {
  if (signal && signal.aborted) { rej(Object.assign(new Error('abort'), { name: 'AbortError' })); return; }
  const w = new Worker(new URL('./analyze.worker.js', import.meta.url), { type: 'module' });
  const stop = () => { w.terminate(); rej(Object.assign(new Error('abort'), { name: 'AbortError' })); };
  if (signal) signal.addEventListener('abort', stop, { once: true });
  w.onmessage = (e) => { if (signal) signal.removeEventListener('abort', stop); res(e.data); w.terminate(); };
  w.onerror = (e) => { if (signal) signal.removeEventListener('abort', stop); rej(e); w.terminate(); };
  w.postMessage(x, [x.buffer]);
});

// → { tempo: { bpm, conf } | null, key: { pc, minor, conf } | null }
export async function analyzeAudio(blob, opts = {}) {
  const x = await decodeMono(blob, opts);
  if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('abort'), { name: 'AbortError' });
  if (typeof Worker !== 'undefined') { try { return await inWorker(x.slice(), opts.signal); } catch (e) { if (e && e.name === 'AbortError') throw e; log('mir', 'разбор в потоке не вышел, считаем на месте: ' + (e && (e.message || e.type) || e), 'w'); } }
  return analyze(x, SR);
}
