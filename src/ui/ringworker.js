// Рабочий поток колец кромки (Стекло 6): держит слой обоев (передаётся один раз на версию), считает кольцо и кодирует PNG вне главного потока.
// Сообщения: { wall: {buf, w, h, S, pad, ver} } — новые обои; { id, p, ver } — кольцо; ответ { id, blob, ms, n } или { id, err }.
import { bakeRing } from './ringmath.js';

let wall = null, ver = '';
self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.wall) { wall = { data: new Uint8ClampedArray(m.wall.buf), w: m.wall.w, h: m.wall.h, S: m.wall.S, pad: m.wall.pad }; ver = m.wall.ver; return; }
  const { id, p } = m;
  try {
    if (!wall || ver !== m.ver) throw new Error('обои в потоке другие (' + ver + ' ≠ ' + m.ver + ')');
    const t0 = performance.now(), r = bakeRing(wall, p);
    const c = new OffscreenCanvas(r.pw, r.ph);
    c.getContext('2d').putImageData(new ImageData(r.data, r.pw, r.ph), 0, 0);
    const blob = await c.convertToBlob({ type: 'image/png' });
    self.postMessage({ id, blob, ms: Math.round(performance.now() - t0), n: r.n });
  } catch (err) { self.postMessage({ id, err: String((err && err.message) || err) }); }
};
