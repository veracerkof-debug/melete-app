// Запасной проигрыватель медиатеки без Signalsmith — на обычных узлах Web Audio (буферы кусками по 2 с и громкость
// на дорожку). Нужен там, где AudioWorklet движка молчит (самопроверка в stretchplayer.js не прошла или сторож
// тишины сработал): дорожки записи с громкостью каждой, перемотка, пауза — работают; скорость меняет и высоту
// (как у плёнки), сдвиг тональности недоступен (setPitch — пустой, lite: true — плеер показывает это).
// Интерфейс — как у stretchplayer.js: currentTime, duration, paused, playbackRate, play(), pause(), load(blob),
// loadParts(blobs, gains), setMix(gains), loadMulti(items, opts) и setPan/setMute/setSolo/setState (мультитрек: N дорожек, см.
// mtcore.js; здесь у каждой дорожки свой узел «слева/справа», созданный один раз), события loadedmetadata / play / pause / ended / error.
// Раскодированные дорожки держатся как Int16 (вдвое меньше float); в узлы уходят куски по 2 с с запасом 1,2 с.
import { isHeld } from './context.js';
import { every, cancel } from './clock.js'; // планировщик кусков — на тиках звукового потока, не засыпает при погашенном экране
import { decodeLogged } from './decode.js';
import { createMt, attachMtApi } from './mtcore.js';
const CHUNK_SEC = 2, AHEAD = 1.2, TICK_MS = 250;
const toI16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = f[i]; o[i] = v >= 1 ? 32767 : v <= -1 ? -32768 : (v * 32767) | 0; } return o; };

export async function createBufferPlayer(c, dest) {
  const p = new EventTarget();
  const fire = (k) => p.dispatchEvent(new Event(k));
  let parts = {}, gains = {}, nodes = {}, len = 0, gen = 0;
  let playing = false, pos = 0, rate = 1, ended = false; // pos — положение в отсчётах
  let baseT = 0, basePos = 0, nextChunk = 0, timer = 0, live = [];
  const CH = Math.round(c.sampleRate * CHUNK_SEC);
  const curSamples = () => (playing ? Math.min(len, basePos + (c.currentTime - baseT) * rate * c.sampleRate) : pos);
  const gainOf = (k) => (gains[k] == null ? 1 : gains[k]);

  function nodeFor(k) {
    if (!nodes[k]) { const g = c.createGain(); g.gain.value = gainOf(k); g.connect(dest); nodes[k] = g; }
    return nodes[k];
  }
  // Мультитрек: на дорожку один раз — вход (разделитель каналов) → громкость слева / справа → слияние → шина; панорама и
  // громкость — только параметрами gL/gR (setTargetAtTime), граф не пересоздаётся. Закон панорамы — mtbudget.panGains.
  let mt = null, mnodes = {}, mtKeys = [];
  function mtNode(k) {
    if (!mnodes[k]) {
      const input = c.createChannelSplitter(2), gL = c.createGain(), gR = c.createGain(), mg = c.createChannelMerger(2);
      gL.gain.value = 0; gR.gain.value = 0;
      input.connect(gL, 0); input.connect(gR, 1); gL.connect(mg, 0, 0); gR.connect(mg, 0, 1); mg.connect(dest);
      mnodes[k] = { input, gL, gR, mg };
    }
    return mnodes[k];
  }
  function mtFree() { // узлы и память дорожек — долой (отмена, другая запись, закрытие)
    for (const k of Object.keys(mnodes)) { const n = mnodes[k]; for (const x of [n.input, n.gL, n.gR, n.mg]) { try { x.disconnect(); } catch { /* */ } } }
    mnodes = {}; mtKeys = [];
  }
  function mtOff() { if (mt) { try { mt.cancel(true); } catch { /* */ } mt = null; parts = {}; } mtFree(); }
  const mtBackend = {
    name: 'узлы Web Audio',
    alloc: async (n, l, keys) => { stopLive(); len = l; mtKeys = keys.slice(); parts = {}; for (const k of keys) mtNode(k); return len / c.sampleRate; },
    put: async (i, k, part) => {
      parts[k] = part;
      if (part.len > len) len = part.len;
      catchUp(k);
      return len / c.sampleRate;
    },
    drop: async (i, k) => { delete parts[k]; },
    levels: (gL, gR) => { const t = c.currentTime; mtKeys.forEach((k, i) => { const n = mnodes[k]; if (!n) return; n.gL.gain.setTargetAtTime(gL[i] || 0, t, 0.02); n.gR.gain.setTargetAtTime(gR[i] || 0, t, 0.02); }); },
    release() { stopLive(); parts = {}; mtFree(); },
  };
  function stopLive() { for (const s of live) { try { s.stop(); } catch { /* */ } } live = []; }
  // кусок дорожки → два канала буфера; дорожка короче записи — дальше тишина (не NaN); div 2 — данные вдвое реже
  function fillChunk(P, s0, n, L, R) {
    if (P.div === 2) {
      const total = P.len || P.L.length * 2, m = Math.max(0, Math.min(n, total - s0)), src = P.L, n2 = src.length;
      for (let i = 0; i < m; i++) { const j = s0 + i, k = j >> 1, a = src[k]; const v = ((j & 1) ? (a + (k + 1 < n2 ? src[k + 1] : a)) * 0.5 : a) / 32767; L[i] = v; R[i] = v; }
    } else if (P.R === P.L) {
      const m = Math.max(0, Math.min(n, P.L.length - s0));
      for (let i = 0; i < m; i++) { const v = P.L[s0 + i] / 32767; L[i] = v; R[i] = v; }
    } else {
      const m = Math.max(0, Math.min(n, P.L.length - s0));
      for (let i = 0; i < m; i++) { L[i] = P.L[s0 + i] / 32767; R[i] = P.R[s0 + i] / 32767; }
    }
  }
  // источник одного куска одной дорожки: старт по общему времени (кусок, начавшийся «в прошлом», — с нужного места)
  function chunkSource(k, s0, at) {
    const P = parts[k], n = Math.min(CH, len - s0), buf = c.createBuffer(2, n, c.sampleRate);
    fillChunk(P, s0, n, buf.getChannelData(0), buf.getChannelData(1));
    const src = c.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate;
    src.connect(mt ? mtNode(k).input : nodeFor(k));
    const startAt = Math.max(c.currentTime, at), skip = startAt > at ? (startAt - at) * rate : 0;
    if (skip < n / c.sampleRate) src.start(startAt, skip);
    live.push(src);
    return src;
  }
  function endNow(my) { if (my !== gen || !playing) return; playing = false; pos = len; ended = true; cancel(timer); timer = 0; fire('ended'); fire('pause'); }
  // куски вперёд: для каждого куска — по источнику на дорожку, старт по общему времени
  function schedule() {
    if (!playing) return;
    const horizon = c.currentTime + AHEAD;
    while (true) {
      const s0 = nextChunk * CH;
      if (s0 >= len) break;
      const at = baseT + (s0 - basePos) / (rate * c.sampleRate);
      if (at > horizon) break;
      const n = Math.min(CH, len - s0);
      let first = true;
      for (const k of Object.keys(parts)) {
        const src = chunkSource(k, s0, at);
        if (first && s0 + n >= len) { const my = gen; src.onended = () => endNow(my); }
        first = false;
      }
      nextChunk++;
    }
    live = live.filter((s) => !s.__done);
    // конец записи по часам: у мультитрека все дорожки могут быть выключены (ни одного источника) — тишина тоже доходит до конца
    if (nextChunk * CH >= len && c.currentTime - baseT >= (len - basePos) / (rate * c.sampleRate) + 0.05) endNow(gen);
  }
  // дорожка мультитрека появилась на ходу (включили, раскодировалась): ей отдать куски, уже расписанные другим, с текущего места
  function catchUp(k) {
    if (!playing || !parts[k]) return;
    for (let idx = Math.floor(curSamples() / CH); idx < nextChunk; idx++) {
      const s0 = idx * CH;
      if (s0 >= len) break;
      chunkSource(k, s0, baseT + (s0 - basePos) / (rate * c.sampleRate));
    }
  }
  function startFrom(samples) {
    stopLive();
    basePos = Math.max(0, Math.min(len, samples)); baseT = c.currentTime + 0.02;
    nextChunk = Math.floor(basePos / CH);
    schedule();
    if (!timer) timer = every(TICK_MS, schedule);
  }
  async function decode(blob) {
    const buf = await decodeLogged(c, await blob.arrayBuffer(), 'плеер', blob.type);
    const n = buf.numberOfChannels;
    const L = toI16(buf.getChannelData(0)), R = toI16(buf.getChannelData(Math.min(1, n - 1)));
    try { if (p.onPcm) p.onPcm(L, R, buf.sampleRate); } catch { /* волна — не главное */ }
    return { L, R, len: buf.length };
  }
  function reset() { mtOff(); stopLive(); playing = false; pos = 0; ended = false; cancel(timer); timer = 0; }

  Object.defineProperties(p, {
    currentTime: { get: () => curSamples() / c.sampleRate, set(t) { const s = Math.max(0, Math.min(len, (+t || 0) * c.sampleRate)); ended = false; if (playing) startFrom(s); else pos = s; } },
    duration: { get: () => len / c.sampleRate },
    paused: { get: () => !playing },
    playbackRate: { get: () => rate, set(r) { r = Math.max(0.25, Math.min(4, +r || 1)); if (r === rate) return; const at = curSamples(); rate = r; if (playing) startFrom(at); } },
    ended: { get: () => ended },
    lite: { value: true },
  });
  p.load = async (blob) => {
    const my = ++gen; reset();
    let P;
    try { P = await decode(blob); } catch (e) { if (my === gen) fire('error'); throw e; }
    if (my !== gen) return 0;
    for (const k of Object.keys(nodes)) { try { nodes[k].disconnect(); } catch { /* */ } }
    nodes = {}; parts = { mix: P }; gains = {}; len = P.len;
    fire('loadedmetadata');
    return len / c.sampleRate;
  };
  p.loadParts = async (blobs, g = {}) => {
    const my = ++gen; reset();
    const next = {};
    let L = 0;
    for (const k of Object.keys(blobs)) {
      let P;
      try { P = await decode(blobs[k]); } catch (e) { if (my === gen) fire('error'); throw e; }
      if (my !== gen) return 0;
      next[k] = P; L = Math.max(L, P.len);
    }
    for (const k of Object.keys(next)) if (next[k].len < L) { const P = next[k], l = new Int16Array(L), r = new Int16Array(L); l.set(P.L); r.set(P.R); next[k] = { L: l, R: r, len: L }; }
    for (const k of Object.keys(nodes)) { try { nodes[k].disconnect(); } catch { /* */ } }
    nodes = {}; parts = next; gains = { ...g }; len = L;
    fire('loadedmetadata');
    return len / c.sampleRate;
  };
  // громкости дорожек — сразу, плавно за 20 мс
  p.setMix = (g) => { if (mt) { mt.setGains(g); return; } gains = { ...g }; for (const k of Object.keys(parts)) { const n = nodeFor(k); n.gain.setTargetAtTime(gainOf(k), c.currentTime, 0.02); } };
  p.setPitch = () => {}; // сдвиг высоты здесь невозможен
  // Мультитрек — тот же интерфейс, что у stretchplayer.js (loadMulti, setPan, setMute, setSolo, setState, mtStatus, события mtstatus / mterror)
  p.loadMulti = async (items, opts = {}) => {
    const my = ++gen; reset();
    for (const k of Object.keys(nodes)) { try { nodes[k].disconnect(); } catch { /* */ } }
    nodes = {}; gains = {};
    const m = createMt({ c, backend: mtBackend, emit: (type, detail) => p.dispatchEvent(Object.assign(new Event(type), { detail })) });
    mt = m;
    let d;
    try { d = await m.load(items, opts); } catch (e) { if (my === gen) fire('error'); throw e; }
    if (my !== gen || mt !== m) return 0;
    fire('loadedmetadata');
    return d || len / c.sampleRate;
  };
  attachMtApi(p, () => mt);
  p.play = async () => {
    if (playing) return;
    try { if (c.state !== 'running' && !isHeld()) await c.resume(); } catch { /* по жесту */ } // пауза из шторки держит контекст
    if (ended || pos >= len - 1) { pos = 0; ended = false; }
    playing = true;
    startFrom(pos);
    fire('play');
  };
  p.pause = () => { if (!playing) return; pos = curSamples(); playing = false; stopLive(); cancel(timer); timer = 0; fire('pause'); };
  p.dispose = () => { reset(); mtFree(); for (const k of Object.keys(nodes)) { try { nodes[k].disconnect(); } catch { /* */ } } nodes = {}; parts = {}; };
  return p;
}
