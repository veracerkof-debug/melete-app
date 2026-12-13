// Профиль устройства (слово автора 13.12.2026): сильное / обычное / слабое. Чистая логика без DOM: считает по данным,
// которые ей отдали (navigator, userAgent, наличие API, замеры долгих задач). Ничего не измеряет само и ничего не шлёт.
// Слабое устройство: ядро ничем не урезается (core/tiers.js), дополнительное по умолчанию убрано под «Показать все»,
// звук — в экономном режиме (audio/perf.js). Переопределение — Настройки → Звук → «Режим устройства» (auto/normal/eco).

export const MODES = ['auto', 'normal', 'eco'];
export const TIERS = ['strong', 'normal', 'weak'];
export const normMode = (m) => (MODES.includes(m) ? m : 'auto');

// Версия Chromium/WebView из userAgent (0 — не определена; Safari и Firefox дают 0, они в оценке не участвуют)
export function chromiumVersion(ua) {
  const m = /(?:Chrome|Chromium|CriOS)\/(\d+)/.exec(String(ua || ''));
  return m ? +m[1] : 0;
}
export const androidVersion = (ua) => { const m = /Android (\d+)/.exec(String(ua || '')); return m ? +m[1] : 0; };

// Возможности — из переданного окружения (в тестах — заглушка)
export function capsOf(env = {}) {
  const w = env.window || {}, A = env.audio || {};
  return {
    worklet: !!(A.AudioWorkletNode || w.AudioWorkletNode),
    offscreen: typeof (w.OffscreenCanvas) !== 'undefined',
    wasm: typeof (w.WebAssembly) !== 'undefined',
    simd: env.simd == null ? null : !!env.simd,      // null — не проверялось
    threads: env.threads == null ? null : !!env.threads,
    pitchKeep: env.pitchKeep == null ? null : !!env.pitchKeep, // playbackRate с preservesPitch (замедление без смены тона)
  };
}

// Профиль по данным: { mem (ГБ, 0 — неизвестно), cores, chromium, android, caps, jank (мс блокировки при запуске) }
// Баллы «слабости»: чем больше, тем слабее; неизвестное баллов не даёт (не наказываем за то, чего не знаем)
export function classify(info = {}) {
  const mem = +info.mem || 0, cores = +info.cores || 0, cv = +info.chromium || 0, jank = +info.jank || 0, caps = info.caps || {};
  const why = []; let score = 0;
  const add = (n, r) => { score += n; why.push(r); };
  if (mem && mem <= 1) add(3, 'mem≤1'); else if (mem && mem <= 2) add(2, 'mem≤2');
  if (cores && cores <= 2) add(2, 'cores≤2'); else if (cores && cores <= 4) add(1, 'cores≤4');
  if (cv && cv < 80) add(3, 'chromium<80'); else if (cv && cv < 90) add(2, 'chromium<90'); else if (cv && cv < 100) add(1, 'chromium<100');
  if (caps.worklet === false) add(2, 'noWorklet');
  if (caps.wasm === false) add(2, 'noWasm');
  if (caps.simd === false) add(1, 'noSimd');
  if (caps.pitchKeep === false) add(1, 'noPitchKeep');
  if (jank >= 1500) add(3, 'jank≥1500'); else if (jank >= 600) add(1, 'jank≥600');
  // сильное: много памяти и ядер, свежий движок, ничего не тормозило
  const strong = score === 0 && (!mem || mem >= 8) && (!cores || cores >= 8) && (!cv || cv >= 110) && jank < 300 && (mem || cores || cv);
  const tier = score >= 3 ? 'weak' : strong ? 'strong' : 'normal';
  return { tier, score, why };
}

// Что делать при настройке: auto — по профилю; normal — как на обычном; eco — как на слабом
export function resolveMode(mode, prof) {
  const m = normMode(mode), weak = m === 'eco' || (m === 'auto' && !!prof && prof.tier === 'weak');
  return { mode: m, weak, eco: weak, hideExtra: weak, warnExtra: weak };
}

// Суммарная блокировка потока по записям longtask: сколько мс сверх 50 мс на задачу (как «Total Blocking Time»)
export const blocking = (durs) => (durs || []).reduce((s, d) => s + Math.max(0, (+d || 0) - 50), 0);

// Снять данные с окружения (браузер). Каждый шаг в try: сбой одного не мешает остальным; ошибки возвращаются списком
export function probe(g = globalThis) {
  const nav = g.navigator || {}, errs = [];
  const tryit = (name, fn, def) => { try { return fn(); } catch (e) { errs.push(name + ': ' + (e && e.message || e)); return def; } };
  const wasmOk = typeof g.WebAssembly !== 'undefined';
  const simd = wasmOk ? tryit('simd', () => g.WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])), null) : false;
  const threads = tryit('threads', () => typeof g.SharedArrayBuffer !== 'undefined' && !!g.crossOriginIsolated, null);
  const pitchKeep = tryit('pitch', () => typeof g.HTMLMediaElement !== 'undefined' && ('preservesPitch' in g.HTMLMediaElement.prototype || 'webkitPreservesPitch' in g.HTMLMediaElement.prototype), null);
  const caps = capsOf({ window: g, audio: g, simd, threads, pitchKeep });
  const ua = String(nav.userAgent || '');
  return { mem: +nav.deviceMemory || 0, cores: +nav.hardwareConcurrency || 0, chromium: chromiumVersion(ua), android: androidVersion(ua), caps, errs };
}
