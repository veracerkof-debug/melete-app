// Рабочий поток модели «звук → струна и лад» (src/audio/tabmodel.js): признаки записи (music/tabsound.js), прогон модели
// по кадрам нот. Внутрь: { wasmPaths, base, x (моно 22 050 Гц), notes: [{ t, d, m }] } → { k: 'run', frac } … { k: 'done', heard, ms } |
// { k: 'error', msg }. Прервать — terminate() снаружи: поток живёт одну запись, модель после счёта не занимает память.
import * as ort from 'onnxruntime-web';
import { features, fillWindow, framesOf, hearNotes, BINS, HARM, MELS, WIN, STR, CLS } from '../music/tabsound.js';

const BATCH = 8;

self.onmessage = async ({ data: m }) => {
  try {
    const t0 = performance.now();
    ort.env.wasm.wasmPaths = m.wasmPaths; ort.env.wasm.numThreads = 1;
    const s = await ort.InferenceSession.create(m.base + 'tab.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all', externalData: [{ path: 'tab.bin', data: m.base + 'tab.bin' }] });
    const t1 = performance.now(), F = features(m.x), t2 = performance.now();
    const at = framesOf(m.notes, F.frames), list = [...new Set(at)].sort((a, b) => a - b), got = new Map(); // созвучие — один кадр
    for (let i = 0; i < list.length; i += BATCH) {
      const part = list.slice(i, i + BATCH), n = part.length, H = new Float32Array(n * HARM.length * BINS * WIN), M = new Float32Array(n * MELS * WIN);
      part.forEach((t, k) => fillWindow(F, t, H, M, k));
      const r = await s.run({ hcqt: new ort.Tensor('float32', H, [n, HARM.length, BINS, WIN]), mel: new ort.Tensor('float32', M, [n, 1, MELS, WIN]) });
      part.forEach((t, k) => got.set(t, r.prob.data.slice(k * STR * CLS, (k + 1) * STR * CLS)));
      self.postMessage({ k: 'run', frac: Math.min(1, (i + n) / list.length) });
    }
    self.postMessage({ k: 'done', heard: hearNotes(m.notes, at, (j) => got.get(j)), frames: list.length, ms: { model: Math.round(t1 - t0), feat: Math.round(t2 - t1), run: Math.round(performance.now() - t2) } });
  } catch (err) { self.postMessage({ k: 'error', msg: String((err && err.message) || err) }); }
};
