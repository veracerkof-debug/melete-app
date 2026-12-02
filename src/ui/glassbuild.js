// Построитель карт преломления без заморозки кадров (docs/glass/00-concept.md, «Преломление 5»).
// Порядок для ключа карты: память → IndexedDB (glassstore.js, со второго запуска без расчёта) → расчёт. Расчёт — по одной карте за раз:
// в рабочем потоке (glassworker.js, OffscreenCanvas → PNG), а без него — порциями на главном потоке (≤ 4 мс за срез, между срезами
// отдаём кадр). Готовая карта — blob-адрес для feImage; пока её нет, элемент остаётся с прежним размытием (решает liquidglass.js).
import { log } from '../core/log.js';
import { createMapJob } from './glassmap.js';
import { storeGet, storePut, storeClose } from './glassstore.js';

const SLICE_MS = 4, ROWS = 4, WORKER_TIMEOUT = 15000;
const ready = new Map(); // ключ → {disp, spec: blob-адреса, scale, bytes, at}
const pending = new Map(); // ключ → {p, cbs[], state: 'lookup' | 'queued' | 'run'}
let queue = [], computing = false, lastEnd = 0, gen = 0, worker = null, workerBad = '', seq = 0;

export const get = (k) => ready.get(k);
export const busy = () => computing || queue.length > 0;
export const sinceIdle = () => (busy() ? 0 : lastEnd ? performance.now() - lastEnd : Infinity);

const yieldTask = () => new Promise((res) => { // отдать кадр: MessageChannel не дросселируется, как setTimeout в фоне
  if (typeof MessageChannel === 'function') { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); res(); }; c.port2.postMessage(0); } else setTimeout(res, 0);
});
const canWorker = () => !workerBad && typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof OffscreenCanvas.prototype.convertToBlob === 'function';
function viaWorker(p) {
  return new Promise((res, rej) => {
    if (!worker) {
      worker = new Worker(new URL('./glassworker.js', import.meta.url), { type: 'module' });
      worker.onerror = (e) => { workerBad = (e && e.message) || 'ошибка потока'; try { worker.terminate(); } catch { /* уже */ } worker = null; };
    }
    const id = ++seq, w = worker;
    const timer = setTimeout(() => { off(); workerBad = 'нет ответа ' + WORKER_TIMEOUT + ' мс'; try { w.terminate(); } catch { /* уже */ } if (worker === w) worker = null; rej(new Error(workerBad)); }, WORKER_TIMEOUT);
    const off = () => { clearTimeout(timer); w.removeEventListener('message', on); w.removeEventListener('error', onErr); };
    const on = (e) => { const d = e.data || {}; if (d.id !== id) return; off(); d.err ? rej(new Error(d.err)) : res(d); };
    const onErr = () => { off(); rej(new Error(workerBad || 'ошибка потока')); };
    w.addEventListener('message', on); w.addEventListener('error', onErr);
    w.postMessage({ id, p });
  });
}
// Запасной путь: порции по ≤ SLICE_MS, между ними — кадр; PNG через canvas.toBlob (кодирование вне главного потока)
async function viaChunks(p, g) {
  const t0 = performance.now(), job = createMapJob(p); let y = 0, slices = 0;
  while (y < job.H) {
    if (g !== gen) throw new Error('отменено');
    const s = performance.now();
    do { job.step(y, Math.min(job.H, y + ROWS)); y += ROWS; } while (y < job.H && performance.now() - s < SLICE_MS);
    slices++; await yieldTask();
  }
  const enc = async (bytes) => {
    const c = document.createElement('canvas'); c.width = job.W; c.height = job.H;
    c.getContext('2d').putImageData(new ImageData(bytes, job.W, job.H), 0, 0);
    await yieldTask();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob: пусто'))), 'image/png'));
  };
  const disp = await enc(job.disp), spec = await enc(job.spec);
  return { disp, spec, scale: job.scale, ms: Math.round(performance.now() - t0), slices };
}

function finish(k, disp, spec, scale, how) {
  const rec = { disp: URL.createObjectURL(disp), spec: URL.createObjectURL(spec), scale, bytes: disp.size + spec.size, at: Date.now() };
  ready.set(k, rec);
  const e = pending.get(k); pending.delete(k);
  if (e) e.cbs.forEach((f) => { try { f(rec); } catch { /* слушатель не должен рвать очередь */ } });
  return how;
}
async function compute(k, e, g) {
  const p = e.p, t0 = performance.now(); let how = 'поток', r;
  if (canWorker()) {
    try { r = await viaWorker(p); } catch (err) { log('glass', 'карта ' + p.w + 'x' + p.h + ': рабочий поток не вышел (' + ((err && err.message) || err) + ') — считаем порциями на главном потоке', 'w'); r = null; }
  }
  if (!r) { how = 'порции'; r = await viaChunks(p, g); }
  if (g !== gen) return;
  finish(k, r.disp, r.spec, r.scale, how);
  log('glass', 'карта ' + p.w + 'x' + p.h + ' ×' + p.S + ' готова (' + how + '): расчёт ' + (r.ms || 0) + ' мс, всего ' + Math.round(performance.now() - t0) + ' мс, PNG ' + Math.round((r.disp.size + r.spec.size) / 1024) + ' КБ' + (r.slices ? ', срезов ' + r.slices : ''));
  storePut(k, r.disp, r.spec, r.scale);
}
async function pump() {
  if (computing) return;
  const k = queue.shift(); if (!k) return;
  const e = pending.get(k); if (!e) return pump();
  computing = true; e.state = 'run'; const g = gen;
  try { await compute(k, e, g); }
  catch (err) { if (g === gen) { pending.delete(k); log('glass', 'не удалось построить карту ' + e.p.w + 'x' + e.p.h + ': ' + ((err && err.message) || err), 'w'); } }
  computing = false; lastEnd = performance.now();
  if (queue.length) setTimeout(pump, 40); // между картами — пауза: страница успевает отрисовать кадр
}

// Запросить карту: cb(rec) — когда готова (из памяти — сразу не зовётся: проверяйте get(k)). Повторные запросы того же ключа сливаются
export function request(k, p, cb) {
  const old = pending.get(k);
  if (old) { old.cbs.push(cb); return; }
  const e = { p, cbs: [cb], state: 'lookup' }; pending.set(k, e);
  const g = gen;
  storeGet(k).then((rec) => {
    if (g !== gen || pending.get(k) !== e) return;
    if (rec) { finish(k, rec.disp, rec.spec, rec.scale); log('glass', 'карта ' + p.w + 'x' + p.h + ' ×' + p.S + ' из кэша (IndexedDB), без расчёта'); return; }
    e.state = 'queued'; queue.push(k); pump();
  });
}
// Убрать из очереди карты, которые больше не нужны (элемент ушёл), кроме считающейся сейчас
export function prune(wantKeys) { queue = queue.filter((k) => { const keep = wantKeys.has(k); if (!keep) pending.delete(k); return keep; }); }
// Вытеснить давние карты из памяти (адреса отозвать), кроме нужных keep(k)
export function trim(max, keep) {
  for (const k of [...ready.keys()]) { if (ready.size <= max) break; if (keep(k)) continue; const r = ready.get(k); URL.revokeObjectURL(r.disp); URL.revokeObjectURL(r.spec); ready.delete(k); }
}
export function dispose() {
  gen++; queue = []; pending.clear(); computing = false;
  for (const r of ready.values()) { URL.revokeObjectURL(r.disp); URL.revokeObjectURL(r.spec); } ready.clear();
  if (worker) { try { worker.terminate(); } catch { /* уже */ } worker = null; }
  storeClose();
}
export const stats = () => ({ ready: ready.size, queued: queue.length, computing, worker: canWorker() });
