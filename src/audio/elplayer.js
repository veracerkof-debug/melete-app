// Длинные записи сцены без раскодирования в память (19.12.2026, слово автора: «час песни» — но движок сдвига держит запись в
// памяти целиком, час стерео ≈ 0,7 ГБ в Int16 и ≈ 1,4 ГБ при раскодировании: вылет). Такие записи играют потоком из <audio>
// (браузер раскодирует кусками): скорость без смены высоты — да, сдвиг тональности — нет (`pitchless`), дорожки — нет.
// Интерфейс как у createStretchPlayer: load, play, pause, currentTime, duration, paused, playbackRate, setPitch (пустой), destroy и события.
import { isHeld } from './context.js';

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
  p.pitchless = true;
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
