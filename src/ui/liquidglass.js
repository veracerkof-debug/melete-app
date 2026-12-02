// «Жидкое стекло 8» — мгновенная кромка (docs/glass/00-concept.md). Живого SVG-преломления (backdrop-filter: url()) нет: оно стоило 33–50 мс на кадр.
//  • Всё, что ЕДЕТ при прокрутке (карточки, плитки, строки, кнопки в прокручиваемом): кромка — только CSS (glass-polish.css: двухполосная кромка
//    из inset box-shadow), едет вместе с элементом и никогда не устаревает. Колец по обоям у таких элементов нет — ни перепечки, ни ожидания остановки.
//  • НЕПОДВИЖНЫЕ относительно экрана (вкладки, док, плавающие панели, toast: сам или предок fixed/sticky, прокручиваемого предка между ним и окном нет —
//    glassutil.isStillChain): КОЛЬЦО по обоям (ringmath.js, в рабочем потоке ringworker.js, без потока — срезами) рисуется один раз по картинке обоев
//    и перепекается только при смене размера, обоев, силы, режима. Внутри прозрачно, по кромке полоса 5–8 px, блик и тёмная кромка. Кольцо лежит
//    в ::after/::before свободного слота (background: var(--lg-ring)), без вставки узлов.
//  • Кольцо только над ОБОЯМИ (html[data-wall]); без обоев остаётся CSS-кромка и объём (glass-volume.css).
//  • Элементы внутри другого стекла (кнопка в карточке) и с разными радиусами углов — без кольца.
// Включается html[data-lg] (settings.js: applyGlass). Ошибки и числа — в журнал `glass`.
import { log } from '../core/log.js';
import { relevantRecords, lruCache, normStrength, deviceClass, weakReason, isStillChain } from './glassutil.js';
import { bakeRing, bevelFor, foldFor, ringKey, dimKey } from './ringmath.js';
import { ringGet, ringPut, ringStoreInfo } from './ringstore.js';

const SEL = ['.tabbar', '.minibar', '.sdock', '.toast', '.kpalc', '.alert', '.lybi', '.hintpop', '.sheet', '.hcourse', '.hfirst', '.hcard', '.card', '.group', '.plan', '.tcard2', '.stile3', '.scard',
  '.btn', '.pill', '.addbtn', '.round', '.icbtn', '.ic', '.icopt', '.bpick', '.btr', '.bmark', '.bseln', '.avatar', '.seg', '.chip', '.opt', '.hfb'];
const NEST = ['.tabbar', '.minibar', '.sdock', '.sheet', '.alert', '.kpalc', '.toast', '.hintpop', '.lybi', '.hcourse', '.hfirst', '.hcard', '.card', '.group', '.plan', '.tcard2', '.stile3', '.scard', '.seg'];
const q = SEL.join(','), qNest = NEST.join(',');
const MAX = 36, CACHE_MAX = 200, MAX_AREA = 420000, PAD = 24, INFLIGHT = 1, PACE = 60, PER_FRAME = 4, SLICE_MS = 3, TIMEOUT = 15000;
const doc = typeof document !== 'undefined' ? document : null;
const html = doc && doc.documentElement;

let strength = 'normal'; // settings.glassRefStrength: soft | normal | strong
let started = false, off = '', failedWhy = '';
const st = { baked: 0, hits: 0, idb: 0, swaps: 0, ms: 0, maxMs: 0, errors: 0, lastBatch: 0, cssN: 0, wallMs: 0, wallVer: '', how: '', dec: 0, decMs: 0, why: {}, syncN: 0, syncMs: 0, syncMax: 0, flushN: 0, flushMs: 0, flushMax: 0 };

// ---------- пригодность ----------
const mq = (s) => { try { return !!window.matchMedia(s).matches; } catch { return false; } };
const calmWhy = () => (mq('(prefers-reduced-motion: reduce)') ? 'система просит уменьшить движение' : mq('(prefers-reduced-transparency: reduce)') ? 'система просит уменьшить прозрачность' : mq('(forced-colors: active)') ? 'системные цвета' : '');
const devInfo = () => { const n = navigator; return { mem: +n.deviceMemory || 0, cores: +n.hardwareConcurrency || 0, lite: !!(html && html.classList.contains('lite')) }; };
export const devClass = () => deviceClass(devInfo());
function unsupportedReason() {
  if (failedWhy) return failedWhy;
  if (!doc || typeof navigator === 'undefined') return 'нет документа';
  if (typeof document.createElement !== 'function' || !(window.CSS && CSS.supports && CSS.supports('background', 'url(x) no-repeat'))) return 'браузер без нужных возможностей';
  const w = weakReason(devInfo()); if (w) return 'слабое устройство: ' + w;
  return '';
}
// Состояние публикуется событием melete:glass (экран «Оформление» обновляет строку «Кромка: …»); не чаще раза в 150 мс
let emitT = 0;
function emit() { if (emitT || !doc) return; emitT = setTimeout(() => { emitT = 0; try { doc.dispatchEvent(new CustomEvent('melete:glass')); } catch { /* событие не обязательно */ } }, 150); }
export function refractSupported() { return !unsupportedReason(); }
export function refractStatus() {
  const items = rings.size;
  let reason = unsupportedReason(), code = reason ? (failedWhy ? 'error' : /слаб|памят|ядер|экономия/.test(reason) ? 'weak' : 'unsupported') : '';
  if (!reason && html) {
    if (!html.hasAttribute('data-glass')) { reason = 'стекло выключено'; code = 'glass'; }
    else if (html.classList.contains('lite')) { reason = 'экономия (html.lite)'; code = 'lite'; }
    else if (calmWhy()) { reason = calmWhy(); code = 'calm'; }
    else if (!html.hasAttribute('data-lg')) { reason = 'выключено переключателем'; code = 'switch'; }
    else if (!html.hasAttribute('data-wall')) { reason = 'нет обоев (остаётся объём стекла без искажения)'; code = 'nowall'; }
    else if (!started) { reason = 'запускается'; code = 'starting'; }
    else if (off) { reason = off; code = 'error'; }
  }
  const avg = st.baked ? st.ms / st.baked : 0;
  const sy = st.syncN ? st.syncMs / st.syncN : 0, fl = st.flushN ? st.flushMs / st.flushN : 0, dc = st.dec ? st.decMs / st.dec : 0;
  return { on: !reason, reason, code, swaps: st.swaps, idb: st.idb, syncAvg: sy, syncMax: st.syncMax, flushAvg: fl, flushMax: st.flushMax, decAvg: dc, queue: queue.length, store: ringStoreInfo(), cssN: st.cssN, count: items + (st.hits ? ' · cache ' + st.hits : '') + (st.baked ? ' · bake ' + avg.toFixed(1) + ' ms' : ''), class: html ? devClass() : '', strength, rings: items, hits: st.hits, baked: st.baked, bakeAvg: avg, bakeMax: st.maxMs, how: st.how,
    detail: 'CSS ' + st.cssN + ' эл.; по обоям ' + items + ' (неподвижные)' + (st.hits ? ', из кэша ' + st.hits : '') + (st.baked ? ', перепечка ср. ' + avg.toFixed(1) + ' / макс ' + st.maxMs + ' мс' : '') + (st.idb ? ', из хранилища ' + st.idb : '') + ', выкладок ' + st.swaps + ' (проход ср. ' + fl.toFixed(1) + ' / макс ' + st.flushMax.toFixed(0) + ' мс), опросов ' + st.syncN + ' (ср. ' + sy.toFixed(1) + ' / макс ' + st.syncMax.toFixed(0) + ' мс), декод ср. ' + dc.toFixed(0) + ' мс, поводы опроса ' + JSON.stringify(st.why) };
}
export function setRefractStrength(v) { const nv = normStrength(v); if (nv === strength) return; strength = nv; if (html) html.setAttribute('data-lgk', nv); emit(); if (started) { clearAll(); schedule(0); } }
let wish = true;
export function setRefractWish(v) { wish = v !== false; }
export function setRefract(on) { if (!html) return; if (on && wish && html.hasAttribute('data-glass') && !html.classList.contains('lite')) html.setAttribute('data-lg', ''); else html.removeAttribute('data-lg'); }

// ---------- слой обоев (картинка, как её видно на экране: cover, размытие, скрим) ----------
let wall = null, wallPromise = null, wallKey = '';
const num = (cs, n, d = 0) => { const v = parseFloat(cs.getPropertyValue(n)); return Number.isFinite(v) ? v : d; };
function wallSpec() {
  const cs = getComputedStyle(html), m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(cs.getPropertyValue('--gl-wall'));
  if (!m) return null;
  const dim = Math.max(0, Math.min(0.9, num(cs, '--gl-wall-dim', 0.28) + num(cs, '--gl-opp-dim') + num(cs, '--gl-dim-x'))), blur = Math.max(0, num(cs, '--gl-wall-blur', 0));
  const scrim = (cs.getPropertyValue('--gl-scrim') || 'white').trim() === 'black' ? 0 : 255, S = Math.min(devicePixelRatio || 1, 2);
  const lum = html.getAttribute('data-wall-lum') || '';
  return { url: m[1], dim, blur, scrim, S, vw: innerWidth, vh: innerHeight, lum, ver: m[1].slice(-24) + '|' + m[1].length + '|' + dim.toFixed(2) + '|' + blur + '|' + scrim + '|' + S + '|' + innerWidth + 'x' + innerHeight };
}
async function buildWall(sp) {
  const t0 = performance.now(), img = new Image();
  img.decoding = 'async'; img.src = sp.url;
  await img.decode();
  const LW = sp.vw + PAD * 2, LH = sp.vh + PAD * 2, S = sp.S, W = Math.round(LW * S), H = Math.round(LH * S);
  const mk = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const cx = mk.getContext('2d', { willReadFrequently: true }), k = Math.max(LW / img.naturalWidth, LH / img.naturalHeight);
  cx.imageSmoothingQuality = 'high';
  if (sp.blur) cx.filter = 'blur(' + (sp.blur * S) + 'px)';
  cx.drawImage(img, ((LW - img.naturalWidth * k) / 2) * S, ((LH - img.naturalHeight * k) / 2) * S, img.naturalWidth * k * S, img.naturalHeight * k * S);
  cx.filter = 'none';
  if (sp.dim) { cx.fillStyle = 'rgba(' + sp.scrim + ',' + sp.scrim + ',' + sp.scrim + ',' + sp.dim + ')'; cx.fillRect(0, 0, W, H); }
  const d = cx.getImageData(0, 0, W, H);
  st.wallMs = Math.round(performance.now() - t0); st.wallVer = sp.ver;
  return { data: d.data, w: W, h: H, S, pad: PAD, ver: sp.ver, dark: sp.scrim === 0 };
}
// Чтение стилей <html> (getComputedStyle) заставляет браузер пересчитать стили всей страницы — делаем это только когда что-то могло поменяться
// (атрибуты <html>, размер окна, тема системы), а не на каждый опрос (Стекло 7).
let specCache = null, specDirty = true, candDirty = true, dark0 = false;
const specTouch = () => { specDirty = true; stillMemo = new WeakMap(); };
function specNow() { if (specDirty || !specCache) { specCache = wallSpec(); dark0 = darkRead(); specDirty = false; } return specCache; }
async function ensureWall() {
  const sp = specNow();
  if (!sp) { wall = null; wallKey = ''; return null; }
  if (wall && wallKey === sp.ver) return wall;
  if (wallPromise && wallPromise.key === sp.ver) return wallPromise.p;
  const key = sp.ver, p = buildWall(sp).then((w) => {
    if (wallPromise && wallPromise.key === key) wallPromise = null;
    wall = w; wallKey = key; clearAll(); sendWall(w); emit();
    log('glass', 'кромка: слой обоев готов за ' + st.wallMs + ' мс (' + w.w + 'x' + w.h + ', ' + Math.round(w.data.length / 1048576 * 10) / 10 + ' МБ, ' + (worker ? 'рабочий поток' : 'главный поток срезами') + ')');
    return w;
  }, (e) => {
    if (wallPromise && wallPromise.key === key) wallPromise = null;
    emit(); off = 'обои не прочитаны: ' + ((e && (e.message || e.name)) || e); log('glass', 'кромка: слой обоев не построен — ' + off, 'w'); return null;
  });
  wallPromise = { key, p };
  return p;
}

// ---------- расчёт колец: рабочий поток или срезы ----------
let worker = null, workerBad = '', seq = 0, inflight = 0;
const canWorker = () => !workerBad && typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof OffscreenCanvas.prototype.convertToBlob === 'function';
function getWorker() {
  if (!canWorker()) return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./ringworker.js', import.meta.url), { type: 'module' });
      worker.onerror = (e) => { workerBad = (e && e.message) || 'ошибка потока'; log('glass', 'кромка: рабочий поток упал (' + workerBad + '), дальше срезами на главном потоке', 'w'); try { worker.terminate(); } catch { /* уже */ } worker = null; schedule(0); };
    } catch (e) { workerBad = String((e && e.message) || e); worker = null; }
  }
  return worker;
}
function sendWall(w) { const wk = getWorker(); if (wk) { const copy = w.data.slice(); wk.postMessage({ wall: { buf: copy.buffer, w: w.w, h: w.h, S: w.S, pad: w.pad, ver: w.ver } }, [copy.buffer]); } }
const yieldTask = () => new Promise((res) => { if (typeof MessageChannel === 'function') { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); res(); }; c.port2.postMessage(0); } else setTimeout(res, 0); });
function viaWorker(job) {
  return new Promise((res, rej) => {
    const wk = getWorker(); if (!wk) return rej(new Error('нет потока'));
    const id = ++seq, timer = setTimeout(() => { off2(); workerBad = 'нет ответа ' + TIMEOUT + ' мс'; try { wk.terminate(); } catch { /* уже */ } if (worker === wk) worker = null; rej(new Error(workerBad)); }, TIMEOUT);
    const off2 = () => { clearTimeout(timer); wk.removeEventListener('message', on); };
    const on = (e) => { const d = e.data || {}; if (d.id !== id) return; off2(); d.err ? rej(new Error(d.err)) : res(d); };
    wk.addEventListener('message', on); wk.postMessage({ id, p: job.p, ver: wall.ver });
  });
}
async function viaChunks(job) {
  const t0 = performance.now(), p = job.p, pw = Math.ceil(p.w * p.S), ph = Math.ceil(p.h * p.S), buf = new Uint8ClampedArray(pw * ph * 4); let y = 0;
  while (y < ph) { const s = performance.now(); do { bakeRing(wall, p, y, y + 4, buf); y += 4; } while (y < ph && performance.now() - s < SLICE_MS); await yieldTask(); }
  const c = document.createElement('canvas'); c.width = pw; c.height = ph; c.getContext('2d').putImageData(new ImageData(buf, pw, ph), 0, 0);
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob: пусто'))), 'image/png'));
  return { blob, ms: Math.round(performance.now() - t0) };
}

// ---------- цели ----------
const rings = new Map(); // el -> {key, dim, slot, posFix}
const want = new Map(); // el -> ключ, который ему нужен сейчас
const cache = lruCache(); // ключ -> {key, url}
const queue = []; // {key, p, d (расстояние до центра экрана — приоритет)}
const queued = new Set();
const ready = new Map(); // key -> url: готовые кольца, ждут пакетной выкладки (один проход за кадр, чтение до записи)
const seenEls = new Set(), visible = new Set();
const skip = new WeakSet(); // слот занят — не пробуем снова (до перезагрузки страницы)
let mqDark = null, io = null, ro = null, mo = null, hmo = null, timer = 0, burst = 0, logT = 0, flushRaf = 0, pumpT = 0, lastDone = 0;

function measure(el, needSlot) {
  const rc = el.getBoundingClientRect();
  if (rc.width < 24 || rc.height < 24 || rc.width * rc.height > MAX_AREA) return null;
  if (rc.bottom < 0 || rc.top > innerHeight || rc.right < 0 || rc.left > innerWidth) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.display === 'inline' || cs.visibility === 'hidden' || +cs.opacity < 0.2) return null;
  const rs = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
  if (!(rs[0] === rs[1] && rs[1] === rs[2] && rs[2] === rs[3])) return null;
  const mn = Math.min(rc.width, rc.height), r = rs[0].endsWith('%') ? parseFloat(rs[0]) / 100 * mn : parseFloat(rs[0]) || 0;
  return { x: rc.left, y: rc.top, w: rc.width, h: rc.height, r: Math.min(r, mn / 2), pos: cs.position, slot: needSlot ? slotFor(el) : '' };
}
// Неподвижный ли элемент (см. шапку). Результат помним до смены разметки (candDirty) — getComputedStyle предков дорог.
let stillMemo = new WeakMap();
function stillNow(el) {
  let v = stillMemo.get(el);
  if (v === undefined) {
    const chain = []; for (let n = el; n && n.nodeType === 1 && n !== html; n = n.parentElement) { const cs = getComputedStyle(n); chain.push({ pos: cs.position, ov: cs.overflowY === 'visible' ? cs.overflowX : cs.overflowY }); }
    v = isStillChain(chain); stillMemo.set(el, v);
  }
  return v;
}
function slotFor(el) {
  const free = (s) => { const c = getComputedStyle(el, s).content; return !c || c === 'none' || c === 'normal'; };
  return free('::after') ? 'a' : free('::before') ? 'b' : '';
}
const SCALE = () => Math.min(devicePixelRatio || 1, 2);
function paramsFor(m, dark, frost) {
  const B = bevelFor(m.w, m.h, strength), A = foldFor(B, strength), S = SCALE();
  // положение — точное: кольцо только у неподвижных, оно не сдвигается
  return { w: m.w, h: m.h, r: m.r, x: Math.round(m.x), y: Math.round(m.y), S, B, A, lift: frost ? (dark ? 0.3 : 0.36) : (dark ? 0.05 : 0.08), dark, hi: strength === 'strong' ? 1.2 : strength === 'soft' ? 0.7 : 1 };
}
const keyOf = (m) => ringKey(m.w, m.h, m.r, m.x, m.y, wallKey, strength, modeNow(), SCALE());
const dimOf = (m) => dimKey(m.w, m.h, m.r, strength, modeNow(), SCALE());
function clearEl(el) {
  const r = rings.get(el); if (!r) return;
  el.removeAttribute('data-lgr'); el.removeAttribute('data-lgs'); el.style.removeProperty('--lg-ring');
  if (r.posFix) { el.style.removeProperty('position'); el.removeAttribute('data-lgp'); }
  rings.delete(el); want.delete(el); if (ro) ro.unobserve(el);
}
function clearAll() { for (const el of [...rings.keys()]) clearEl(el); want.clear(); queue.length = 0; queued.clear(); ready.clear(); }
// запись (без чтения стилей): m получен заранее
function show(el, key, url, m) {
  let r = rings.get(el);
  if (!r) {
    const slot = m.slot; if (!slot) { want.delete(el); skip.add(el); return; }
    r = { key: '', dim: '', slot, posFix: false };
    if (m.pos === 'static') { el.style.position = 'relative'; el.setAttribute('data-lgp', ''); r.posFix = true; }
    rings.set(el, r); if (ro) ro.observe(el);
  }
  r.key = key; r.dim = dimOf(m);
  el.style.setProperty('--lg-ring', 'url("' + url + '")');
  if (el.getAttribute('data-lgr') !== r.slot) el.setAttribute('data-lgr', r.slot);
  el.removeAttribute('data-lgs'); st.swaps++; emit();
}

// Очередь расчёта: самые близкие к центру экрана первыми; не во время прокрутки; пауза PACE между кольцами, чтобы не складывать
// декодирование картинок и перекраску в один кадр; рабочий поток один (INFLIGHT).
function pump() {
  if (pumpT) return;
  if (!wall || inflight >= INFLIGHT || !queue.length) return;
  const wait = PACE - (performance.now() - lastDone);
  if (wait > 4) { pumpT = setTimeout(() => { pumpT = 0; pump(); }, wait); return; }
  let bi = 0; for (let i = 1; i < queue.length; i++) if (queue[i].d < queue[bi].d) bi = i;
  const job = queue.splice(bi, 1)[0]; queued.delete(job.key);
  if (![...want.values()].includes(job.key)) { pump(); return; } // уже не нужен
  inflight++;
  (async () => {
    const t0 = performance.now();
    try {
      let blob = null, how = '';
      const stored = await ringGet(job.key);
      if (stored) { blob = stored; st.idb++; how = 'хранилище'; }
      else {
        const r = getWorker() ? await viaWorker(job) : await viaChunks(job);
        blob = r.blob; st.baked++; st.ms += r.ms; st.maxMs = Math.max(st.maxMs, r.ms); st.how = getWorker() ? 'поток' : 'срезы'; how = 'расчёт';
        ringPut(job.key, blob); burst++; logSoon();
      }
      const url = URL.createObjectURL(blob);
      await predecode(url);
      cache.set(job.key, { key: job.key, url });
      cache.trim(CACHE_MAX, (rec) => [...rings.values()].some((x) => x.key === rec.key), (rec) => { try { URL.revokeObjectURL(rec.url); } catch { /* уже */ } });
      ready.set(job.key, url); flushSoon();
    } catch (e) {
      st.errors++;
      log('glass', 'кромка: кольцо ' + job.key.slice(0, 48) + ' не посчитано (' + Math.round(performance.now() - t0) + ' мс) — ' + ((e && (e.message || e.name)) || e), 'w');
      if (st.errors >= 4 && !failedWhy) { failedWhy = 'ошибки расчёта колец (' + st.errors + ')'; log('glass', 'кромка выключена: ' + failedWhy + '; остаётся CSS-объём', 'w'); html.removeAttribute('data-lg'); }
    } finally { inflight--; lastDone = performance.now(); pumpT = 0; pump(); }
  })();
}
// Картинку декодируем заранее (вне главного потока): при выкладке в ::after она уже готова и кадр не ждёт декодирования
function predecode(url) {
  return new Promise((res) => {
    const t0 = performance.now(), img = new Image(); let done = false;
    const fin = () => { if (done) return; done = true; st.decMs += performance.now() - t0; st.dec++; res(); };
    setTimeout(fin, 400); img.decoding = 'async'; img.src = url;
    if (img.decode) img.decode().then(fin, fin); else img.onload = img.onerror = fin;
  });
}
// Выкладка готовых колец пакетом: за кадр не больше PER_FRAME элементов; сначала чтение всех (без записей между ними), потом запись.
function flushSoon() { if (flushRaf || !started) return; flushRaf = requestAnimationFrame(flush); }
function flush() {
  flushRaf = 0;
  if (!started || !ready.size) return;
  const t0 = performance.now(), jobs = [];
  for (const [el, k] of want) {
    if (jobs.length >= PER_FRAME) break;
    const url = ready.get(k); if (!url) continue;
    const r = rings.get(el); if (r && r.key === k) continue;
    if (!el.isConnected) { want.delete(el); continue; }
    jobs.push([el, k, url]);
  }
  const plan = [];
  for (const [el, k, url] of jobs) { const m = measure(el, !rings.has(el)); if (m && keyOf(m) === k) plan.push([el, k, url, m]); else { want.delete(el); schedule(150, 'flush'); } }
  for (const [el, k, url, m] of plan) show(el, k, url, m);
  const pend = new Set(); for (const [el, k] of want) { const r = rings.get(el); if (ready.has(k) && !(r && r.key === k)) pend.add(k); }
  for (const k of [...ready.keys()]) if (!pend.has(k)) ready.delete(k);
  const dt = performance.now() - t0; st.flushN++; st.flushMs += dt; st.flushMax = Math.max(st.flushMax, dt);
  if (ready.size) flushSoon();
}
const modeNow = () => (html.getAttribute('data-gmode') === 'frost' ? 'f' : 'c');
const darkRead = () => (getComputedStyle(html).getPropertyValue('--gl-scrim') || '').trim() === 'black';
const darkNow = () => dark0;
function logSoon() { if (logT) return; logT = setTimeout(() => { logT = 0; const s = refractStatus(); log('glass', 'кромка: ' + s.detail + '; за последние перепечки ' + burst + ', ошибок ' + st.errors + ', очередь ' + queue.length + ', ' + (st.how || '—') + ', обои ' + st.wallMs + ' мс'); burst = 0; }, 2500); }

function watchCandidates() {
  if (!candDirty) return; candDirty = false; stillMemo = new WeakMap();
  for (const el of seenEls) if (!el.isConnected) { seenEls.delete(el); visible.delete(el); if (io) io.unobserve(el); clearEl(el); }
  doc.querySelectorAll(q).forEach((el) => { if (!seenEls.has(el)) { seenEls.add(el); if (io) io.observe(el); } });
}
async function sync() {
  timer = 0;
  if (!started || !html.hasAttribute('data-lg')) return;
  if (!html.hasAttribute('data-wall')) { if (rings.size) clearAll(); return; }
  const w = await ensureWall(); if (!w || !started) return;
  const t0 = performance.now();
  watchCandidates();
  // --- чтение: ничего не пишем в страницу, пока не измерим всё ---
  const frost = modeNow() === 'f', dark = darkNow(), vw = innerWidth, vh = innerHeight, list = []; let cssN = 0;
  for (const el of visible) {
    if (skip.has(el)) continue;
    const rc = el.getBoundingClientRect();
    if (rc.bottom < 0 || rc.top > vh || rc.right < 0 || rc.left > vw) continue;
    if (el.parentElement && el.parentElement.closest(qNest)) { if (rings.has(el)) clearEl(el); continue; }
    if (!stillNow(el)) { cssN++; if (rings.has(el)) clearEl(el); continue; }   // едет с содержимым — кромка CSS, кольца нет
    list.push([el, Math.hypot(rc.left + rc.width / 2 - vw / 2, rc.top + rc.height / 2 - vh / 2)]);
  }
  st.cssN = cssN;
  list.sort((a, b) => a[1] - b[1]);
  const keep = new Set(), items = []; let n = 0;
  for (const [el, d] of list) {
    if (n >= MAX) break;
    const m = measure(el, !rings.has(el)); if (!m) continue;
    n++; keep.add(el); items.push([el, m, d]);
  }
  // --- решения (без записей в DOM) ---
  const hide = [];
  for (const [el, m, d] of items) {
    const key = keyOf(m), r = rings.get(el);
    want.set(el, key);
    if (r && r.key === key) continue;
    const c = cache.get(key);
    if (c) { st.hits++; ready.set(key, c.url); if (r && r.dim !== dimOf(m)) hide.push(el); continue; }
    // прежнее кольцо скрывается только при другом размере/радиусе/силе (у неподвижного положение не меняется)
    if (r && r.dim !== dimOf(m)) hide.push(el);
    if (!queued.has(key)) { queued.add(key); queue.push({ key, p: paramsFor(m, dark, frost), d }); }
  }
  // --- запись ---
  for (const el of hide) el.setAttribute('data-lgs', '');
  for (const el of [...rings.keys()]) if (!keep.has(el)) clearEl(el);
  for (const el of [...want.keys()]) if (!keep.has(el)) want.delete(el);
  const wk = new Set(want.values());
  for (let i = queue.length - 1; i >= 0; i--) if (!wk.has(queue[i].key)) { queued.delete(queue[i].key); queue.splice(i, 1); }
  for (const k of [...ready.keys()]) if (!wk.has(k)) ready.delete(k);
  const dt = performance.now() - t0; st.syncN++; st.syncMs += dt; st.syncMax = Math.max(st.syncMax, dt);
  flushSoon(); pump();
}
function schedule(ms = 200, why = '') { if (timer) return; if (why) st.why[why] = (st.why[why] || 0) + 1; timer = setTimeout(() => { timer = 0; (window.requestIdleCallback ? requestIdleCallback((d) => { sync().catch(fail); }, { timeout: 500 }) : sync().catch(fail)); }, ms); }
function fail(e) { emit(); log('glass', 'кромка: сбой прохода — ' + ((e && (e.stack || e.message)) || e), 'w'); }
const onResize = () => { specTouch(); schedule(250, 'resize'); };

// ---------- запуск / остановка ----------
function on() {
  if (started) return; started = true; emit(); off = ''; failedWhy = ''; specDirty = true; candDirty = true;
  ro = new ResizeObserver(() => schedule(300, 'ro'));
  io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); } schedule(200, 'io'); });
  mo = new MutationObserver((ms) => { if (relevantRecords(ms, { sel: q })) { candDirty = true; schedule(200, 'mo'); } });
  mo.observe(doc.body, { childList: true, subtree: true });
  addEventListener('resize', onResize);
  try { mqDark = matchMedia('(prefers-color-scheme: dark)'); mqDark.addEventListener('change', specTouch); } catch { mqDark = null; }
  log('glass', 'кромка запускается: ' + (canWorker() ? 'рабочий поток' : 'срезами на главном потоке') + ', сила ' + strength + ', класс ' + devClass());
  schedule(0);
}
function stop() {
  if (!started) return; started = false; emit();
  if (mo) mo.disconnect(); if (ro) ro.disconnect(); if (io) io.disconnect(); io = null; seenEls.clear(); visible.clear();
  removeEventListener('resize', onResize); if (mqDark) { try { mqDark.removeEventListener('change', specTouch); } catch { /* уже */ } mqDark = null; }
  clearTimeout(timer); timer = 0; clearTimeout(pumpT); pumpT = 0; if (flushRaf) { cancelAnimationFrame(flushRaf); flushRaf = 0; }
  clearAll(); cache.clear((rec) => { try { URL.revokeObjectURL(rec.url); } catch { /* уже */ } });
  wall = null; wallKey = ''; wallPromise = null; if (worker) { try { worker.terminate(); } catch { /* уже */ } worker = null; }
}
function watch() {
  const check = () => {
    const ok = html.hasAttribute('data-lg') && html.hasAttribute('data-glass') && !html.classList.contains('lite') && !calmWhy();
    if (ok) { on(); schedule(0); } else stop();
  };
  hmo = new MutationObserver((ms) => { specTouch(); emit(); if (ms.some((m) => m.attributeName === 'data-gmode' || m.attributeName === 'data-theme')) { clearAll(); } check(); if (started) schedule(150, 'html'); });
  hmo.observe(html, { attributes: true, attributeFilter: ['data-lg', 'data-glass', 'data-wall', 'data-wall-lum', 'data-theme', 'data-gmode', 'class', 'style'] });
  check();
}
if (html) { if (doc.body) watch(); else if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', watch, { once: true }); }
