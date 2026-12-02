// «Жидкое стекло» — живое поведение: свет от пальца, капля активной вкладки, сближение плашки с панелью вкладок.
// Работает только при html[data-glass]; при выключении снимает слушатели и убирает вставленные элементы (docs/glass/00-concept.md).
import { log } from '../core/log.js';
import { relevantRecords, frameOnce } from './glassutil.js';

const LIGHT = '.tabbar,.minibar,.sdock,.toast,.sheet,.btn,.ic,.round,.pill,.tcard2';
const PRESS = '.ic,.round,.toast,.sdock'; // у остальных упругое нажатие уже в glass-shell.css
const SURFACE = 'canvas,.piano,.keys,.key,.fretboard,.staff,.score,[data-nogl],input,textarea,select';
const root = document.documentElement;

let on = false;
let down = null;      // { el, glow }
let mo = null, ro = null;
const positioned = new WeakSet(); // элементы, у которых положение уже проверено (getComputedStyle на каждое касание не нужен)
const lens = new Map(); // tabbar -> { el, x, w }

const safe = (what, fn) => { try { return fn(); } catch (e) { try { log('glass', what + ': ' + (e && e.message), 'w'); } catch {} } };

/* ---- свет от пальца ---- */
function endTouch() {
  if (!down) return;
  const { el, glow } = down; down = null;
  el.classList.remove('gl-touch'); glow.classList.remove('on');
  setTimeout(() => { if (!el.classList.contains('gl-touch')) glow.remove(); }, 450);
  document.removeEventListener('pointerup', endTouch, true);
  document.removeEventListener('pointercancel', endTouch, true);
}
function onDown(e) {
  safe('touch', () => {
    if (down) endTouch();
    const t = e.target; if (!(t instanceof Element) || t.closest(SURFACE)) return;
    const el = t.closest(LIGHT); if (!el) return;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    el.style.setProperty('--gl-x', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    el.style.setProperty('--gl-y', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    let glow = el.querySelector(':scope > .gl-glow'), fresh = false;
    if (!glow) { fresh = true; glow = document.createElement('span'); glow.className = 'gl-glow'; glow.setAttribute('aria-hidden', 'true'); el.appendChild(glow); }
    if (!positioned.has(el)) { positioned.add(el); if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; }
    el.classList.add('gl-touch', 'gl-hold'); if (el.matches(PRESS)) el.classList.add('gl-pr');
    if (fresh) void glow.offsetWidth; // принудительная раскладка нужна только новому свету — чтобы переход начался с нуля
    glow.classList.add('on');
    down = { el, glow };
    document.addEventListener('pointerup', endTouch, true);
    document.addEventListener('pointercancel', endTouch, true);
  });
}

/* ---- капля активной вкладки ---- */
function placeLens(bar, first) {
  const tab = bar.querySelector('.tab[aria-current="page"]');
  let st = lens.get(bar);
  if (!tab) { if (st) st.el.style.opacity = '0'; return; }
  const br = bar.getBoundingClientRect(), tr = tab.getBoundingClientRect();
  if (!tr.width || !br.width) return;
  if (!st) {
    const el = document.createElement('div');
    el.className = 'gl-lens gl-nofx'; el.setAttribute('aria-hidden', 'true');
    bar.insertBefore(el, bar.firstChild);
    st = { el, x: null, w: null, t: 0 }; lens.set(bar, st); first = true;
  }
  const x = Math.round(tr.left - br.left), w = Math.round(tr.width);
  const el = st.el;
  el.style.height = Math.round(tr.height) + 'px';
  el.style.top = Math.round(tr.top - br.top) + 'px';
  if (first || st.x === null) {
    el.classList.add('gl-nofx');
    el.style.translate = x + 'px 0'; el.style.width = w + 'px';
    void el.offsetWidth; el.classList.remove('gl-nofx'); el.style.opacity = '';
    bar.classList.add('gl-has-lens');
  } else if (x !== st.x || w !== st.w) {
    const dir = x > st.x ? 1 : -1;
    el.style.transformOrigin = dir > 0 ? '0% 50%' : '100% 50%';
    el.classList.add('gl-stretch');
    clearTimeout(st.t); st.t = setTimeout(() => el.classList.remove('gl-stretch'), 170);
    el.style.translate = x + 'px 0'; el.style.width = w + 'px'; el.style.opacity = '';
  }
  st.x = x; st.w = w;
}
function syncBars() {
  if (!on) return;
  safe('lens', () => {
    const bars = new Set(document.querySelectorAll('.tabbar'));
    for (const [bar, st] of lens) if (!bars.has(bar) || !bar.isConnected) { clearTimeout(st.t); st.el.remove(); bar.classList.remove('gl-has-lens'); lens.delete(bar); if (ro) ro.unobserve(bar); }
    bars.forEach((bar) => { if (ro && !lens.has(bar)) ro.observe(bar); placeLens(bar, false); });
    near();
  });
}
const frame = frameOnce(syncBars);
function schedule() { if (on) frame.run(); }
// страница меняется постоянно; вкладки и плашка нужны, когда они появились, исчезли или сменилась активная вкладка
const NEED = '.tabbar,.minibar,.tab';
const onMutate = (ms) => { if (relevantRecords(ms, { sel: NEED, attr: (m) => m.attributeName === 'aria-current' && !!m.target.classList && m.target.classList.contains('tab') })) schedule(); };

/* ---- плашка над панелью вкладок: общее свечение, пока ближе 12 px ---- */
function near() {
  const mb = document.querySelector('.minibar'), tb = document.querySelector('.tabbar');
  const ok = mb && tb && (() => {
    const a = mb.getBoundingClientRect(), b = tb.getBoundingClientRect();
    const gap = b.top - a.bottom;
    return a.width && b.width && gap > -2 && gap < 12 && a.left < b.right && a.right > b.left;
  })();
  document.querySelectorAll('.gl-near').forEach((n) => { if (!ok || (n !== mb && n !== tb)) n.classList.remove('gl-near'); });
  if (ok) { mb.classList.add('gl-near'); tb.classList.add('gl-near'); }
}

function start() {
  if (on) return; on = true;
  document.addEventListener('pointerdown', onDown, { passive: true, capture: true });
  mo = new MutationObserver(onMutate);
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver(schedule);
  window.addEventListener('resize', schedule); window.addEventListener('orientationchange', schedule);
  document.querySelectorAll('.tabbar').forEach((b) => ro && ro.observe(b));
  schedule();
}
function stop() {
  if (!on) return; on = false;
  document.removeEventListener('pointerdown', onDown, true);
  endTouch();
  if (mo) mo.disconnect(); if (ro) ro.disconnect(); mo = ro = null;
  window.removeEventListener('resize', schedule); window.removeEventListener('orientationchange', schedule);
  frame.cancel();
  for (const [bar, st] of lens) { clearTimeout(st.t); st.el.remove(); bar.classList.remove('gl-has-lens'); }
  lens.clear();
  document.querySelectorAll('.gl-glow').forEach((n) => n.remove());
  document.querySelectorAll('.gl-near,.gl-touch,.gl-hold,.gl-pr').forEach((n) => n.classList.remove('gl-near', 'gl-touch', 'gl-hold', 'gl-pr'));
}

function apply() { safe('apply', () => (root.hasAttribute('data-glass') ? start() : stop())); }
safe('init', () => {
  if (typeof MutationObserver === 'undefined' || typeof document.addEventListener !== 'function' || !root || typeof root.hasAttribute !== 'function') return;
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-glass'] });
  if (document.body) apply(); else document.addEventListener('DOMContentLoaded', apply, { once: true });
});
