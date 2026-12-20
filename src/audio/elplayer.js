// Длинные записи сцены без раскодирования в память (19.12.2026, слово автора: «час песни» — но движок сдвига держит запись в
// памяти целиком, час стерео ≈ 0,7 ГБ в Int16 и ≈ 1,4 ГБ при раскодировании: вылет). Такие записи играют потоком из <audio>
// (браузер раскодирует кусками): скорость без смены высоты — да, сдвиг тональности — нет (`pitchless`), дорожки — нет.
// Интерфейс как у createStretchPlayer: load, play, pause, currentTime, duration, paused, playbackRate, setPitch (пустой), destroy и события.
// 20.12.2026: сдвиг тональности потоком — createStreamShiftPlayer (ниже): тот же <audio>, звук идёт через узел растяжки
// в режиме «живой вход» — высота меняется в реальном времени, память не растёт с длиной записи (час — как минута).
import { isHeld } from './context.js';
import { log } from '../core/log.js';
import { createLiveStretchNode, stretchAvailable } from './stretchplayer.js';

// Больше скольки секунд запись идёт потоком: по памяти устройства (ГБ × 150 с, от 5 до 20 минут); память неизвестна — 10 минут
export const longLimitSec = (deviceMemory) => (deviceMemory > 0 ? Math.max(300, Math.min(1200, Math.round(deviceMemory * 150))) : 600);
export const isLong = (durSec, sizeBytes, deviceMemory) => {
  const lim = longLimitSec(deviceMemory);
  if (durSec > 0) return durSec > lim;
  return sizeBytes > 0 ? sizeBytes > lim * 24000 : false; // нет длины: ~ 190 кбит/с — 24 КБ на секунду; WAV длиннее, но он редко без длины
};

export function createElPlayer(c, dest) {
  const p = new EventTarget(), el = new Audio();
  el.preload = 'auto'; el.crossOrigin = 'anonymous';
  try { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch { /* */ }
  let url = '', src = null, dead = false, ended = false;
  const fire = (k) => p.dispatchEvent(new Event(k));
  src = c.createMediaElementSource(el);
  src.connect(dest);
  el.addEventListener('ended', () => { ended = true; fire('ended'); fire('pause'); });
  el.addEventListener('pause', () => { if (!ended) fire('pause'); });
  el.addEventListener('play', () => { ended = false; fire('play'); });
  el.addEventListener('error', () => { if (!dead) fire('error'); });
  p.pitchless = true; p.stream = true; // stream — запись идёт потоком из элемента (а не из памяти)
  Object.defineProperties(p, {
    currentTime: { get: () => el.currentTime || 0, set(t) { try { el.currentTime = Math.max(0, +t || 0); ended = false; } catch { /* */ } } },
    duration: { get: () => (Number.isFinite(el.duration) ? el.duration : 0) },
    paused: { get: () => el.paused },
    ended: { get: () => ended },
    playbackRate: { get: () => el.playbackRate, set(r) { el.playbackRate = Math.max(0.25, Math.min(4, +r || 1)); } },
  });
  p.load = (blob) => new Promise((res, rej) => {
    if (url) { try { URL.revokeObjectURL(url); } catch { /* */ } }
    url = URL.createObjectURL(blob);
    const ok = () => { el.removeEventListener('error', bad); fire('loadedmetadata'); res(p.duration); };
    const bad = () => { el.removeEventListener('loadedmetadata', ok); rej(new Error('stream')); };
    el.addEventListener('loadedmetadata', ok, { once: true }); el.addEventListener('error', bad, { once: true });
    el.src = url; ended = false;
  });
  p.play = async () => {
    try { if (c.state !== 'running' && !isHeld()) await c.resume(); } catch { /* по жесту */ }
    if (ended) { el.currentTime = 0; ended = false; }
    await el.play();
  };
  p.pause = () => { el.pause(); };
  p.setPitch = () => false; // сдвига нет — снаружи узнают по pitchless
  p.latency = () => 0;
  p.destroy = () => { dead = true; try { el.pause(); el.removeAttribute('src'); el.load(); } catch { /* */ } try { src.disconnect(); } catch { /* */ } if (url) { try { URL.revokeObjectURL(url); } catch { /* */ } url = ''; } };
  return p;
}

// Высота в полутонах после разбора аргументов setPitch (полутоны + центы; мусор — 0; предел ±24)
export const pitchOf = (s, cents) => { const v = (+s || 0) + (+cents || 0) / 100; return Number.isFinite(v) ? Math.max(-24, Math.min(24, v)) : 0; };

// Поток со сдвигом тональности: <audio> → MediaElementSource ─┬→ «сухо» ─────────────→ dest
//                                                             └→ узел растяжки (живой вход) → «сдвиг» → dest
// Узлы создаются один раз. Сдвиг 0 — звучит «сухо» (без окраски растяжкой), узел выключен (не тратит процессор);
// сдвиг ≠ 0 — узел включается, через его задержку «сдвиг» плавно сменяет «сухо». Смена сдвига на ходу — параметром узла.
// Темп — у элемента (playbackRate + preservesPitch), высота — у узла. Узел не поднялся — обычный поток без сдвига (pitchless).
// makeNode/makeEl — для тестов. → проигрыватель с интерфейсом createStretchPlayer
export async function createStreamShiftPlayer(c, dest, { makeNode = createLiveStretchNode, makeEl = createElPlayer } = {}) {
  let node = null;
  if (stretchAvailable() || makeNode !== createLiveStretchNode) {
    try { node = await makeNode(c); } catch (e) { log('audio', 'поток со сдвигом: узел растяжки не поднялся — ' + ((e && (e.message || e.name)) || e) + '; играет без сдвига', 'w'); node = null; }
  }
  if (!node) return makeEl(c, dest);
  const mid = c.createGain(), dry = c.createGain(), wet = c.createGain();
  dry.gain.value = 1; wet.gain.value = 0;
  mid.connect(dry); dry.connect(dest);
  mid.connect(node); node.connect(wet); wet.connect(dest);
  const p = makeEl(c, mid);
  p.pitchless = false;
  let semi = 0, lat = 0.12, on = false;
  try { const l = await node.latency(); if (typeof l === 'number' && l > 0 && l < 2) lat = l; } catch { /* задержка по умолчанию */ }
  node.onprocessorerror = (e) => {
    log('audio', 'поток со сдвигом: ошибка процессора растяжки — ' + ((e && e.message) || 'processorerror') + '; дальше без сдвига', 'e');
    const t = c.currentTime; dry.gain.setTargetAtTime(1, t, 0.03); wet.gain.setTargetAtTime(0, t, 0.03); semi = 0; on = false;
    p.dispatchEvent(Object.assign(new Event('procerror'), { detail: (e && e.message) || 'processorerror' }));
  };
  p.setPitch = (s = 0, cents = 0) => {
    const n = pitchOf(s, cents), t = c.currentTime;
    semi = n;
    if (n) {
      try { node.schedule({ active: true, semitones: n, output: t, outputTime: t }); } catch (e) { log('audio', 'поток со сдвигом: узел не принял сдвиг — ' + ((e && e.message) || e), 'w'); return false; }
      if (!on) { on = true; dry.gain.setTargetAtTime(0, t + lat, 0.03); wet.gain.setTargetAtTime(1, t + lat, 0.03); } // узел отвечает с задержкой — переход после неё
    } else if (on) {
      on = false;
      dry.gain.setTargetAtTime(1, t, 0.03); wet.gain.setTargetAtTime(0, t, 0.03);
      try { node.schedule({ active: false, semitones: 0, output: t + 0.25, outputTime: t + 0.25 }); } catch { /* выключение — не главное */ }
    }
    return true;
  };
  p.pitch = () => semi;
  p.latency = () => (on ? lat : 0);
  const d0 = p.destroy;
  p.destroy = () => {
    d0();
    try { node.schedule({ active: false }); } catch { /* */ }
    for (const n of [mid, dry, wet, node]) { try { n.disconnect(); } catch { /* */ } }
  };
  return p;
}
