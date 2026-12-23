// Что слышно о струнах: модель «звук → струна и лад» (E. Reyhanlıoğlu, MIT; веса скачиваются при сборке — build/models.json,
// build/tabmodel) в рабочем потоке. Нет модели (веб-версия) — аппликатуру выбирает только удобство руки.
import { log } from '../core/log.js';

export const tabModelSupported = () => !(typeof __WEB_BUILD__ !== 'undefined' && __WEB_BUILD__) && typeof Worker !== 'undefined';

// x — моно 22 050 Гц (буфер уходит в поток), notes — [{ t, d, m }] → { promise → [{ z, p } | null], cancel }
export function hearStrings(x, notes, { onProgress = () => {} } = {}) {
  let w = null, fail = null;
  const promise = new Promise((res, rej) => {
    fail = rej;
    w = new Worker(new URL('./tabmodel.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data: m }) => {
      if (m.k === 'run') onProgress(m.frac);
      else if (m.k === 'done') { log('jobs', 'табы, струны по звуку: нот ' + notes.length + ', кадров ' + m.frames + ', модель ' + m.ms.model + ' мс, признаки ' + m.ms.feat + ' мс, счёт ' + m.ms.run + ' мс'); res(m.heard); }
      else if (m.k === 'error') rej(new Error(m.msg));
    };
    w.onerror = (e) => rej(new Error(e.message || 'worker'));
    w.postMessage({ wasmPaths: new URL('ort/', document.baseURI).href, base: new URL('models/tab/', document.baseURI).href, x, notes }, [x.buffer]);
  }).finally(() => { if (w) w.terminate(); w = null; });
  return { promise, cancel() { fail(new Error('cancel')); } };
}
