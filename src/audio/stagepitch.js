// Запись в плеере сцены со сдвигом тональности (слово автора 08.12.2026). Обычный <audio> сдвинуть высоту без темпа не умеет,
// поэтому при сдвиге ≠ 0 запись идёт на движке медиатеки (stretchplayer, Signalsmith): те же узлы, шина media, громкость — своим узлом.
// Снаружи — как элемент <audio> (play, pause, paused, currentTime, duration, volume, playbackRate, onended): сцена не знает разницы.
// Короткая запись — в память целиком (stretchplayer), длинная (elplayer.isLong: порог по памяти устройства) — потоком из
// <audio> через узел растяжки в режиме «живой вход» (elplayer.createStreamShiftPlayer, 20.12.2026): длина не ограничена.
import { createStretchPlayer, stretchAvailable } from './stretchplayer.js';
import { createStreamShiftPlayer, isLong } from './elplayer.js';

export const SHIFT_MAX = 6;
export const shiftClamp = (n) => Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, Math.round(+n || 0)));
// можно ли сдвинуть запись: нужен только движок (AudioWorklet) — длина больше не ограничивает (длинная идёт потоком)
export const shiftOk = (r) => !!r && stretchAvailable();
// как пойдёт запись со сдвигом: 'mem' — в память целиком, 'stream' — потоком; '' — сдвиг недоступен
const devMem = () => (typeof navigator !== 'undefined' ? navigator.deviceMemory : 0);
export const shiftMode = (r, mem = devMem()) => (!shiftOk(r) ? '' : isLong(r.dur || 0, (r.blob && r.blob.size) || 0, mem) ? 'stream' : 'mem');

// bus — узел шины (audio.bus('media')); → { el, destroy }. onFail(причина) — движок не поднялся или запись не раскодировалась.
// stream — играть потоком (shiftMode(r) === 'stream'): запись не раскодируется в память, сдвиг — узлом на живом входе
export function createShiftedEl(bus, blob, semi, { pos = 0, onFail = () => {}, stream = false } = {}) {
  const c = bus.context, g = c.createGain();
  g.gain.value = 1; g.connect(bus);
  let p = null, dead = false, vol = 1, rate = 1, pend = pos, failed = false, semiV = semi;
  const ready = (async () => {
    p = stream ? await createStreamShiftPlayer(c, g) : await createStretchPlayer(c, g);
    if (stream && p.pitchless) { p.destroy(); p = null; throw Object.assign(new Error('stream-nopitch'), { reason: 'поток без узла растяжки' }); }
    p.addEventListener('ended', () => { if (!dead && el.onended) el.onended(); });
    p.addEventListener('procerror', () => { if (!dead && !failed) { failed = true; onFail('procerror'); } });
    await p.load(blob);
    if (dead) { p.destroy(); return null; }
    p.setPitch(semiV, 0, false);
    if (rate !== 1) p.playbackRate = rate;
    if (pend > 0) p.currentTime = pend;
    return p;
  })().catch((e) => { if (!dead && !failed) { failed = true; onFail((e && (e.reason || e.message)) || 'load'); } return null; });
  const el = {
    dataset: {}, onended: null, onerror: null,
    get paused() { return !p || p.paused; },
    get duration() { return p ? p.duration : 0; },
    get currentTime() { return p ? p.currentTime : pend; },
    set currentTime(v) { pend = Math.max(0, +v || 0); if (p) p.currentTime = pend; },
    get volume() { return vol; },
    set volume(v) { vol = Math.max(0, Math.min(1, +v || 0)); g.gain.setTargetAtTime(vol, c.currentTime, 0.02); },
    get playbackRate() { return rate; },
    set playbackRate(r) { rate = Math.max(0.25, Math.min(4, +r || 1)); if (p) p.playbackRate = rate; },
    set preservesPitch(_) { /* движок (и поток — preservesPitch у элемента) всегда сохраняет высоту */ },
    async play() { const q = await ready; if (!q) throw new Error('player'); return q.play(); },
    pause() { if (p) p.pause(); },
    // сменить сдвиг на ходу (без перезагрузки записи): плавно, параметром узла
    setSemi(n) { semiV = n; if (p) p.setPitch(n, 0, false); },
  };
  const destroy = () => { dead = true; try { if (p) p.pause(); } catch { /* */ } try { if (p) p.destroy(); } catch { /* */ } try { g.disconnect(); } catch { /* */ } };
  return { el, destroy, ready };
}
