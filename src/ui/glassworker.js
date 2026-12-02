// Рабочий поток карт преломления: считает попиксельно и кодирует PNG (OffscreenCanvas.convertToBlob) вне главного потока,
// чтобы кадры не замирали (docs/glass/00-concept.md, «Преломление 5»). Ответ: { id, disp: Blob, spec: Blob, scale, ms } или { id, err }.
import { createMapJob } from './glassmap.js';

const png = async (bytes, W, H) => {
  const c = new OffscreenCanvas(W, H);
  c.getContext('2d').putImageData(new ImageData(bytes, W, H), 0, 0);
  return c.convertToBlob({ type: 'image/png' });
};
self.onmessage = async (e) => {
  const { id, p } = e.data || {};
  try {
    const t0 = performance.now();
    const job = createMapJob(p);
    job.step(0, job.H);
    const [disp, spec] = [await png(job.disp, job.W, job.H), await png(job.spec, job.W, job.H)];
    self.postMessage({ id, disp, spec, scale: job.scale, ms: Math.round(performance.now() - t0) });
  } catch (err) { self.postMessage({ id, err: String((err && err.message) || err) }); }
};
