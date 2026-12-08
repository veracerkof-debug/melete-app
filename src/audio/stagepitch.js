// Запись в плеере сцены со сдвигом тональности (слово автора 08.12.2026). Обычный <audio> сдвинуть высоту без темпа не умеет,
// поэтому при сдвиге ≠ 0 запись идёт на движке медиатеки (stretchplayer, Signalsmith): те же узлы, шина media, громкость — своим узлом.
// Снаружи — как элемент <audio> (play, pause, paused, currentTime, duration, volume, playbackRate, onended): сцена не знает разницы.
// Движок грузит запись в память целиком, поэтому длинные (SHIFT_MAX_SEC) не берутся — остаются на <audio> без сдвига.
import { createStretchPlayer, stretchAvailable } from './stretchplayer.js';

export const SHIFT_MAX_SEC = 600, SHIFT_MAX = 6;
export const shiftClamp = (n) => Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, Math.round(+n || 0)));
// можно ли сдвинуть запись: движок есть, запись не длиннее 10 минут (нет длины — по размеру файла)
export const shiftOk = (r) => !!r && stretchAvailable() && (r.dur > 0 ? r.dur <= SHIFT_MAX_SEC : (r.blob ? r.blob.size <= 30 * 1024 * 1024 : false));

// bus — узел шины (audio.bus('media')); → { el, destroy }. onFail(причина) — движок не поднялся или запись не раскодировалась
export function createShiftedEl(bus, blob, semi, { pos = 0, onFail = () => {} } = {}) {
  const c = bus.context, g = c.createGain();
  g.gain.value = 1; g.connect(bus);
  let p = null, dead = false, vol = 1, rate = 1, pend = pos, failed = false, semiV = semi;
  const ready = (async () => {
    p = await createStretchPlayer(c, g);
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
    set preservesPitch(_) { /* движок всегда сохраняет высоту */ },
    async play() { const q = await ready; if (!q) throw new Error('player'); return q.play(); },
    pause() { if (p) p.pause(); },
    // сменить сдвиг на ходу (без перезагрузки записи): плавно, параметром узла
    setSemi(n) { semiV = n; if (p) p.setPitch(n, 0, false); },
  };
  const destroy = () => { dead = true; try { if (p) p.pause(); } catch { /* */ } try { if (p) p.destroy(); } catch { /* */ } try { g.disconnect(); } catch { /* */ } };
  return { el, destroy, ready };
}
