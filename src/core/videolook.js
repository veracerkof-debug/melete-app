// Табы по видео: в моменты нот смотрим на гриф. Свой скрытый <video> переставляется по времени, из кадра — гриф
// (core/fretboard.worker.js) и руки (core/handmodel.js), вместе — где пальцы (music/tabfuse.js: lookOf). Всё на устройстве.
import { lookOf } from '../music/tabfuse.js';
import { landmarker } from './handmodel.js';
import { log } from './log.js';

const MAX_SIDE = 1280, AFTER = 0.07, NEAR = 0.05, GIVE_UP = 14; // кадр — через 70 мс после удара: палец уже стоит; столько кадров подряд без грифа с начала — его в видео нет
const SEEK_MS = 4000, BOARD_MS = 20000, STUCK = 4; // столько перемоток подряд не вышло — видео не перематывается

const once = (el, ok, ms) => new Promise((res, rej) => {
  const end = (f, v) => { clearTimeout(tm); el.removeEventListener(ok, good); el.removeEventListener('error', bad); f(v); };
  const good = () => end(res), bad = () => end(rej, new Error('video')), tm = setTimeout(() => end(rej, new Error('timeout')), ms);
  el.addEventListener(ok, good); el.addEventListener('error', bad);
});

// blob — видео, times — секунды нот → { promise → { looks: [взгляд | null по нотам], frames, board, hand, reason }, cancel }
export function watchFrets(blob, times, { onProgress = () => {} } = {}) {
  let cancelled = false, halt = null;
  const halted = new Promise((_, rej) => { halt = rej; }); // отмена и смерть потока обрывают любое ожидание
  halted.catch(() => {});
  const wait = (p) => Promise.race([p, halted]);
  const stop = () => { if (cancelled) throw new Error('cancel'); };
  const promise = (async () => {
    const t0 = performance.now(), v = document.createElement('video'), url = URL.createObjectURL(blob);
    const worker = new Worker(new URL('./fretboard.worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (e) => halt(new Error('поток грифа: ' + (e.message || 'не запустился')));
    const board = (img, hands) => new Promise((res, rej) => { const tm = setTimeout(() => rej(new Error('поток грифа не ответил')), BOARD_MS); worker.onmessage = (e) => { clearTimeout(tm); res(e.data); }; worker.postMessage({ img, hands }, [img.data.buffer]); });
    try {
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      await wait(once(v, 'loadeddata', 15000));
      const lm = await wait(landmarker());
      stop();
      // созвучие — один кадр
      const moments = [];
      [...new Set(times)].sort((a, b) => a - b).forEach((t) => { const m = moments[moments.length - 1]; if (m && t - m.t < NEAR) return; moments.push({ t, look: null }); });
      const k = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight)), W = Math.round(v.videoWidth * k), H = Math.round(v.videoHeight * k);
      if (!W || !H) throw new Error('video');
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      let seenB = 0, seenH = 0, skipped = 0, stuck = 0, done = 0, why = {};
      for (const m of moments) {
        stop();
        try {
          v.currentTime = Math.min(Math.max(0, (v.duration || 1e9) - 0.05), m.t + AFTER);
          await wait(once(v, 'seeked', SEEK_MS));
          stuck = 0;
        } catch (e) { if (e.message !== 'timeout') throw e; skipped++; onProgress(++done / moments.length); if (++stuck >= STUCK) break; continue; }
        g.drawImage(v, 0, 0, W, H);
        let hands = [];
        try { hands = (lm.detectForVideo(c, performance.now()).landmarks || []).map((h) => h.map((p) => ({ x: p.x * W, y: p.y * H }))); } catch (e) { why['руки: ' + e.message] = 1; }
        if (hands.length) seenH++;
        const fb = await wait(board(g.getImageData(0, 0, W, H), hands));
        if (fb.ok) { seenB++; m.look = lookOf(fb, hands); } else why[fb.reason] = (why[fb.reason] || 0) + 1;
        onProgress(++done / moments.length);
        if (!seenB && done >= GIVE_UP) break;
      }
      const looks = times.map((t) => { let b = null; for (const m of moments) { if (m.t > t + 1e-6) break; b = m; } return b && t - b.t < NEAR ? b.look : null; });
      const n = looks.filter(Boolean).length;
      log('jobs', 'табы, взгляд на гриф: кадров ' + done + ' из ' + moments.length + ' (' + W + '×' + H + '), гриф ' + seenB + ', руки ' + seenH + ', нот с пальцами ' + n + ' из ' + times.length +
        (skipped ? ', не перемоталось ' + skipped : '') + (Object.keys(why).length ? ', без грифа: ' + Object.entries(why).map(([a, b]) => a + ' ' + b).join(', ') : '') + ', ' + Math.round(performance.now() - t0) + ' мс', n ? '' : 'w');
      return { looks, frames: done, board: seenB, hand: seenH };
    } finally { worker.terminate(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  })();
  return { promise, cancel() { cancelled = true; halt(new Error('cancel')); } };
}
