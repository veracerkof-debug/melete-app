// «Жидкое стекло» — движок преломления кромки (docs/glass/00-concept.md, 02-web-techniques.md).
// backdrop-filter: url(#фильтр) = карта смещения (закон Снеллиуса, squircle) + блик по кромке. Только Chromium.
// Карты рисуются в canvas один раз на размер и кэшируются; фильтры пересобираются только при смене округлённого
// размера и не во время жеста. Не больше 3 преломляющих элементов; большие — без преломления.
// Включается атрибутом html[data-lg] (ставит applyGlass в core/settings.js); при просадке кадров снимает его сам.
import { log } from '../core/log.js';
import { relevantRecords, lruCache, frameLimit } from './glassutil.js';

const SELECTORS = [ // в порядке приоритета
  '.tabbar', '.minibar', '.sdock', '.toast', '.kpalc', '.alert', '.lybi', '.glov', '.mkdock',
];
const MAX_ACTIVE = 3, MAX_AREA = 90000, STEP = 4, CACHE_MAX = 12;
const NS = 'http://www.w3.org/2000/svg';

let failed = false; // авто-откат: до перезапуска не включать
const doc = typeof document !== 'undefined' ? document : null;
const html = doc && doc.documentElement;

export function refractSupported() {
  if (failed || !doc || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (!/Chrome\/\d+/.test(ua) || /Firefox|FxiOS|CriOS|EdgiOS|Gecko\/\d+ Firefox/.test(ua)) return false;
  const v = +(/Chrome\/(\d+)/.exec(ua) || [])[1];
  if (v < 100) return false;
  return !!(window.CSS && CSS.supports && CSS.supports('backdrop-filter', 'blur(1px)'));
}
const mq = (q) => { try { return !!window.matchMedia(q).matches; } catch { return false; } };
const calm = () => !mq('(prefers-reduced-motion: reduce)') && !mq('(prefers-reduced-transparency: reduce)');

export function setRefract(on) {
  if (!html) return;
  const want = !!on && refractSupported() && calm() && !html.classList.contains('lite') && html.hasAttribute('data-glass');
  if (want) { if (!html.hasAttribute('data-lg')) html.setAttribute('data-lg', ''); } else if (html.hasAttribute('data-lg')) html.removeAttribute('data-lg');
}

// ---------- карты ----------
const convexSquircle = (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);
function table(bezel, thickness = 40, ior = 1.5, n = 128) {
  const mags = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), d = 0.001, f = convexSquircle;
    const slope = (f(Math.min(1, x + d)) - f(Math.max(0, x - d))) / (2 * d) * (thickness / bezel);
    const th1 = Math.atan(Math.abs(slope)), th2 = Math.asin(Math.sin(th1) / ior);
    mags[i] = Math.tan(th1 - th2) * (f(x) * thickness + thickness * 0.5);
  }
  let max = 1e-6; for (const m of mags) if (m > max) max = m;
  return { mags, max };
}
function sdRound(px, py, w, h, r) {
  const qx = Math.abs(px - w / 2) - (w / 2 - r), qy = Math.abs(py - h / 2) - (h / 2 - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
  let gx, gy;
  if (qx > 0 || qy > 0) { gx = Math.sign(px - w / 2) * ox; gy = Math.sign(py - h / 2) * oy; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; }
  else if (qx > qy) { gx = Math.sign(px - w / 2); gy = 0; } else { gx = 0; gy = Math.sign(py - h / 2); }
  return { dist, gx, gy };
}
function makeMaps(w, h, radius, bezel) {
  const { mags, max } = table(bezel);
  const mk = () => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cd = mk(), cs = mk();
  const id = cd.getContext('2d').createImageData(w, h), is = cs.getContext('2d').createImageData(w, h);
  const L = [Math.cos(-60 * Math.PI / 180), Math.sin(-60 * Math.PI / 180)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const { dist, gx, gy } = sdRound(x + 0.5, y + 0.5, w, h, radius);
    let r = 128, g = 128, a = 0;
    const depth = -dist;
    if (depth > 0 && depth < bezel) {
      const m = mags[Math.round(depth / bezel * (mags.length - 1))] / max;
      r = 128 - gx * m * 127; g = 128 - gy * m * 127;
      const k = Math.abs(gx * L[0] + gy * L[1]);
      a = Math.min(255, 255 * k * Math.pow(1 - depth / bezel, 2.2) * 1.2);
    }
    id.data[o] = r; id.data[o + 1] = g; id.data[o + 2] = 128; id.data[o + 3] = 255;
    is.data[o] = 255; is.data[o + 1] = 255; is.data[o + 2] = 255; is.data[o + 3] = a;
  }
  cd.getContext('2d').putImageData(id, 0, 0); cs.getContext('2d').putImageData(is, 0, 0);
  return { disp: cd.toDataURL(), spec: cs.toDataURL(), scale: max * 2 };
}

// ---------- фильтры (кэш по ключу) ----------
let svg = null; const cache = lruCache(); // key -> {id, node}; давнее вытесняется (glassutil.js)
const specK = () => { // сила блика по теме: на тёмном мягче, на светлом ярче (белый на светлом и так слабее виден)
  const th = html.getAttribute('data-theme');
  const dark = th === 'dark' || th === 'oled' || (!th && mq('(prefers-color-scheme: dark)'));
  return dark ? 0.75 : 1.15;
};
function container() {
  if (svg && svg.isConnected) return svg;
  svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  svg.setAttribute('data-lg-defs', '');
  doc.body.appendChild(svg);
  return svg;
}
function filterFor(w, h, r) {
  const key = w + 'x' + h + 'r' + r;
  let e = cache.get(key); // get освежает ключ
  if (e) return e;
  const bezel = Math.max(8, Math.min(28, Math.round(Math.min(w, h) * 0.32)));
  const t0 = performance.now();
  const m = makeMaps(w, h, r, bezel);
  const id = 'lg-' + w + 'x' + h + 'r' + r;
  const host = container();
  host.insertAdjacentHTML('beforeend',
    `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
    `<feImage href="${m.disp}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="d"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="d" scale="${m.scale.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="refr"/>` +
    `<feImage href="${m.spec}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="s0"/>` +
    `<feComponentTransfer in="s0" result="s"><feFuncA type="linear" slope="${specK()}"/></feComponentTransfer>` +
    `<feComposite in="s" in2="refr" operator="over"/></filter>`);
  e = { id, node: host.lastElementChild };
  cache.set(key, e);
  cache.trim(CACHE_MAX, (old) => inUse(old.id), (old) => old.node.remove());
  const ms = Math.round(performance.now() - t0);
  if (ms > 120) log('glass', 'карта преломления ' + w + 'x' + h + ' заняла ' + ms + ' мс', 'w');
  return e;
}
const inUse = (id) => { for (const el of active.keys()) if (el.style.getPropertyValue('--lg-f') === 'url(#' + id + ')') return true; return false; };
function retintAll() { if (!cache.size) return; const k = specK(); cache.values().forEach((e) => e.node.querySelectorAll('feFuncA').forEach((f) => f.setAttribute('slope', k))); }

// ---------- цели ----------
const active = new Map(); // el -> ключ
let ro = null, timer = 0, busyUntil = 0, mo = null, hmo = null, started = false;
const onResize = () => schedule(300);
const q = SELECTORS.join(',');

function measure(el) {
  const rc = el.getBoundingClientRect();
  if (rc.width < 24 || rc.height < 24 || rc.width * rc.height > MAX_AREA) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  const rd = (v) => Math.max(STEP, Math.round(v / STEP) * STEP);
  const w = rd(rc.width), h = rd(rc.height);
  const r0 = parseFloat(cs.borderTopLeftRadius) || 0;
  return { w, h, r: Math.min(rd(r0), Math.floor(Math.min(w, h) / 2)) };
}
function drop(el) { active.delete(el); el.removeAttribute('data-lg-on'); el.style.removeProperty('--lg-f'); if (ro) ro.unobserve(el); }

function sync() {
  timer = 0;
  if (!html.hasAttribute('data-lg')) return;
  if (performance.now() < busyUntil) { schedule(); return; } // жест или прокрутка — позже
  const found = [], seen = new Set();
  for (const sel of SELECTORS) doc.querySelectorAll(sel).forEach((el) => { if (!seen.has(el)) { seen.add(el); found.push(el); } });
  const want = [];
  for (const el of found) { if (want.length >= MAX_ACTIVE) break; const m = measure(el); if (m) want.push([el, m]); }
  const keep = new Set(want.map((x) => x[0]));
  for (const el of [...active.keys()]) if (!keep.has(el)) drop(el);
  for (const [el, m] of want) {
    const key = m.w + 'x' + m.h + 'r' + m.r;
    if (active.get(el) === key) continue;
    try {
      const f = filterFor(m.w, m.h, m.r);
      el.style.setProperty('--lg-f', 'url(#' + f.id + ')');
      el.setAttribute('data-lg-on', '');
      if (!active.has(el) && ro) ro.observe(el);
      active.set(el, key);
    } catch (e) { log('glass', 'не удалось собрать фильтр преломления ' + m.w + 'x' + m.h + ': ' + (e && e.message || e), 'w'); drop(el); }
  }
}
function schedule(ms = 220) { if (timer) return; timer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(sync, { timeout: 600 }) : sync()), ms); }
const touch = () => { busyUntil = performance.now() + 250; };

// ---------- авто-откат по кадрам ----------
let guardOn = false;
function guard() {
  if (guardOn) return; guardOn = true;
  const frames = []; let long = 0, last = 0, t0 = 0, po = null;
  try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 100) long++; }); po.observe({ type: 'long-animation-frame', buffered: false }); } catch { po = null; }
  const stop = (why) => {
    if (po) po.disconnect();
    if (why) {
      failed = true; setRefract(false);
      log('glass', 'преломление выключено до перезапуска: ' + why, 'w');
    } else log('glass', 'преломление включено, кадры в норме (' + active.size + ' эл.)');
  };
  const start = () => {
    t0 = 0; last = 0;
    const tick = (t) => {
      if (!html.hasAttribute('data-lg')) { if (po) po.disconnect(); guardOn = false; return; }
      if (doc.hidden) { frames.length = 0; t0 = 0; last = 0; requestAnimationFrame(tick); return; }
      if (!t0) t0 = t;
      if (last) frames.push(t - last);
      last = t;
      if (t - t0 < 3000) { requestAnimationFrame(tick); return; }
      const s = frames.slice().sort((a, b) => a - b), med = s[s.length >> 1] || 0;
      const ref = s[Math.floor(s.length * 0.1)] || 16.7; // самые быстрые кадры ≈ частота экрана: на 30 Гц (экономия) порог выше, откат не срабатывает ложно
      if (med > frameLimit(ref)) stop('медиана кадра ' + med.toFixed(1) + ' мс при частоте экрана ≈ ' + Math.round(1000 / ref) + ' Гц');
      else if (long >= 3) stop('длинных кадров > 100 мс: ' + long);
      else stop('');
    };
    requestAnimationFrame(tick);
  };
  // меряем на первом касании/прокрутке (там нагрузка), но не позже чем через 10 с
  let go = false; const once = () => { if (go) return; go = true; removeEventListener('pointerdown', once, true); removeEventListener('scroll', once, true); setTimeout(start, 50); };
  addEventListener('pointerdown', once, true); addEventListener('scroll', once, true);
  setTimeout(once, 10000);
}

// ---------- запуск / остановка ----------
function on() {
  if (started) return; started = true;
  container();
  ro = new ResizeObserver(() => schedule(300));
  // страница меняется постоянно (списки, счётчики, касания); просыпаемся только когда появилось или исчезло то, что преломляем
  mo = new MutationObserver((ms) => { if (relevantRecords(ms, { sel: q })) schedule(); });
  mo.observe(doc.body, { childList: true, subtree: true });
  ['pointerdown', 'pointermove', 'touchmove', 'wheel'].forEach((ev) => addEventListener(ev, touch, { passive: true, capture: true }));
  addEventListener('scroll', touch, { passive: true, capture: true });
  addEventListener('resize', onResize);
  schedule(0); guard();
}
function off() {
  if (!started) return; started = false;
  if (mo) mo.disconnect(); if (ro) ro.disconnect();
  ['pointerdown', 'pointermove', 'touchmove', 'wheel'].forEach((ev) => removeEventListener(ev, touch, true));
  removeEventListener('scroll', touch, true);
  removeEventListener('resize', onResize);
  for (const el of [...active.keys()]) drop(el);
  active.clear(); clearTimeout(timer); timer = 0;
  // фильтры и карты (data-URI холстов) не держим, пока стекло выключено — при включении соберутся заново
  cache.clear((e) => e.node.remove()); if (svg) { svg.remove(); svg = null; }
}
function watch() {
  const check = () => { if (html.hasAttribute('data-lg') && (!calm() || html.classList.contains('lite'))) { html.removeAttribute('data-lg'); return; } if (html.hasAttribute('data-lg')) on(); else off(); };
  hmo = new MutationObserver((ms) => { if (ms.some((m) => m.attributeName === 'data-theme')) retintAll(); check(); });
  hmo.observe(html, { attributes: true, attributeFilter: ['data-lg', 'data-glass', 'data-theme', 'class'] });
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retintAll); } catch { /* старый WebView */ }
  check();
}
if (html) { if (doc.body) watch(); else if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', watch, { once: true }); }
