// Журнал нагрузки от «Жидкого стекла» (слово автора 02.12.2026: «чисто посмотреть»). Ничего не делает, пока стекло выключено или
// приложение не на экране. Раз в минуту (на экране) снимает 3-секундную пробу главного потока и пишет:
//  • задержку таймера (MessageChannel каждые ≈16 мс): средняя и p95 — признак того, что главный поток занят (в мс сверх нормы);
//  • кадры rAF: медиана и p95;
//  • длинные кадры (long-animation-frame): сколько и сколько мс блокировки за минуту → доля времени (%);
//  • число колец кромки, перепечка (шт., ср./макс мс, из кэша памяти и хранилища), выкладок колец, время прохода выкладки и опроса, декодирование (Стекло 7).
// Значения идут в диагностику (src/core/diag.js: gauge/time) под ключами glass.* при включённом стекле и glassoff.* при выключенном
// (проба и без стекла — чтобы сравнить «со стеклом» и «без»), и одной строкой раз в 5 минут в журнал `glass`.
// Честно: нагрузку на видеочип (SVG-фильтры, размытие) из веб-страницы не видно; видно только то, что она делает с главным потоком и кадрами.
import { log } from '../core/log.js';
import { gauge, count } from '../core/diag.js';
import { refractStatus } from './liquidglass.js';

const html = typeof document !== 'undefined' ? document.documentElement : null;
let loafMs = 0, loafN = 0, loafT0 = 0, po = null, timer = 0, running = false, logN = 0, win = [];

const q = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const avgOf = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

function probe(ms = 3000) { // задержка таймера + кадры rAF в окне ms
  return new Promise((res) => {
    const lat = [], fr = [], ch = new MessageChannel();
    let t0 = performance.now(), last = 0, due = t0 + 16;
    ch.port1.onmessage = () => { const now = performance.now(); lat.push(Math.max(0, now - due)); due = now + 16; if (now - t0 < ms) setTimeout(() => ch.port2.postMessage(0), 16); };
    ch.port2.postMessage(0);
    const raf = (t) => { if (last) fr.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(raf); else res({ lat, fr }); };
    requestAnimationFrame(raf);
  });
}

async function tick() {
  if (!html || !html.hasAttribute('data-glass') || document.visibilityState !== 'visible') return;
  const on = !html.hasAttribute('data-lg') ? 'glassoff' : 'glass';
  const { lat, fr } = await probe();
  const dt = performance.now() - loafT0, busy = dt > 0 ? Math.min(100, (loafMs / dt) * 100) : 0;
  const m = { lat: avgOf(lat), latP95: q(lat, 0.95), fr50: q(fr, 0.5), fr95: q(fr, 0.95), busy, loafN, loafMs };
  gauge(on + '.timerlag', m.lat); gauge(on + '.timerlag95', m.latP95); gauge(on + '.frame50', m.fr50); gauge(on + '.frame95', m.fr95); gauge(on + '.busy', m.busy);
  count(on + '.probes');
  try { const rs = refractStatus(); if (on === 'glass') { gauge('glass.rings', rs.rings || 0); gauge('glass.bakeAvg', rs.bakeAvg || 0); gauge('glass.syncMax', rs.syncMax || 0); gauge('glass.flushMax', rs.flushMax || 0); } } catch { /* журнал нагрузки не мешает */ }
  loafMs = 0; loafN = 0; loafT0 = performance.now();
  win.push(m);
  if (++logN % 5 === 0) { // раз в 5 минут — строка в журнал
    let st = {}; try { st = refractStatus(); } catch { /* */ }
    const a = (k) => avgOf(win.map((x) => x[k]));
    log('glass', 'нагрузка за ' + win.length + ' мин (' + (on === 'glass' ? 'со стеклом и кромкой' : 'стекло без кромки') + '): блокировка главного потока ≈ ' + a('busy').toFixed(1) + ' % (длинных кадров ' + win.reduce((s, x) => s + x.loafN, 0) + ', ' + Math.round(win.reduce((s, x) => s + x.loafMs, 0)) + ' мс), задержка таймера ср. ' + a('lat').toFixed(1) + ' / p95 ' + a('latP95').toFixed(1) + ' мс, кадр p50 ' + a('fr50').toFixed(1) + ' / p95 ' + a('fr95').toFixed(1) + ' мс, колец ' + (st.rings == null ? '?' : st.rings) + ', перепечка ср. ' + (st.bakeAvg || 0).toFixed(1) + ' / макс ' + (st.bakeMax || 0) + ' мс (' + (st.baked || 0) + ' шт., из кэша ' + (st.hits || 0) + ', ' + (st.how || '—') + ')');
    win = [];
  }
}

export function start() {
  if (running || !html) return; running = true;
  loafT0 = performance.now(); loafMs = 0; loafN = 0;
  try {
    if (typeof PerformanceObserver !== 'undefined' && (PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame')) {
      po = new PerformanceObserver((l) => { for (const e of l.getEntries()) { loafN++; loafMs += e.duration; } });
      po.observe({ type: 'long-animation-frame', buffered: false });
    }
  } catch { po = null; }
  timer = setInterval(() => { tick().catch((e) => log('glass', 'проба нагрузки не удалась — ' + (e && (e.name || e.message) || e), 'w')); }, 60000);
}
export function stop() {
  if (!running) return; running = false;
  clearInterval(timer); timer = 0; if (po) { po.disconnect(); po = null; } win = []; logN = 0;
}

// Автозапуск: работает, пока html[data-glass]; при выключении стекла — снимается полностью
if (html) {
  const sync = () => { if (html.hasAttribute('data-glass')) start(); else stop(); };
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['data-glass'] });
  sync();
}
