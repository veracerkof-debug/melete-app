// «Жидкое стекло» — движок преломления кромки (docs/glass/00-concept.md, 02-web-techniques.md).
// backdrop-filter: url(#фильтр) = карта смещения (закон Снеллиуса, squircle) + блик по кромке. Только Chromium.
// Карты рисуются в canvas один раз на размер и кэшируются; фильтры пересобираются только при смене округлённого
// размера и не во время жеста. Бюджет по классу устройства (glassutil.js): слабое — выключено; обычное — до 3 панелей и 10 малых
// (кнопки, значки, плитки), только видимые (IntersectionObserver); строки списков и потомки линз/размытия — не преломляются.
// Откат по кадрам ступенчатый: сначала снимаются малые, потом всё (с записью в журнал).
// Включается атрибутом html[data-lg] (ставит applyGlass в core/settings.js); при просадке кадров снимает его сам.
import { log } from '../core/log.js';
import { relevantRecords, lruCache, frameLimit, deviceClass, weakReason, budgetFor, nextLevel, pickTargets, listLike, alphaOf, bezelFor, peakFor, foldAt, fresnelAt, bodyFor, milkFor, mapScale, lgKey, normStrength, strengthParams, BIG_AREA } from './glassutil.js';

// Панели (крупное, приоритет по порядку) и малые цели (кнопки, значки, плитки). Строки списков не преломляем (listLike).
const BIG_SEL = ['.tabbar', '.minibar', '.sdock', '.toast', '.kpalc', '.alert', '.lybi', '.glov', '.mkdock', '.sheet', '.hcourse', '.hfirst', '.hcard', '.card', '.group', '.plan'];
const SMALL_SEL = ['.tcard2', '.btn', '.pill', '.addbtn', '.round', '.icbtn', '.ic', '.bpick', '.btr', '.bmark', '.avatar'];
const MAX_AREA = 300000, STEP = 4, CACHE_MAX = 28, BUILD_MS = 12;
const NS = 'http://www.w3.org/2000/svg';

let failed = false; // авто-откат: до перезапуска не включать
let level = 0; // ступень отката: 1 — малые сняты, 2 — всё (= failed)
const doc = typeof document !== 'undefined' ? document : null;
const html = doc && doc.documentElement;

let failedWhy = ''; // причина авто-отката (для строки состояния)
let strength = 'strong'; // settings.glassRefStrength: soft | normal | strong
// Причина, по которой браузер/устройство не годится ('' — годится). Сомнение — в пользу «включить» (страхует откат по кадрам):
// Android WebView ("; wv)", Chrome/NN) подходит; deviceMemory/hardwareConcurrency не сообщаются — не слабое.
function unsupportedReason() {
  if (failed) return 'откат по кадрам: ' + (failedWhy || 'кадры просели');
  if (!doc || typeof navigator === 'undefined') return 'нет документа';
  const ua = navigator.userAgent || '';
  if (/Firefox|FxiOS|Gecko\/\d+ Firefox/.test(ua) || !/(Chrome|Chromium|CriOS|EdgA?|Edg)\/\d+/.test(ua)) return 'браузер без поддержки SVG-фильтра в backdrop-filter (' + ua.slice(0, 60) + ')';
  const v = +(/(?:Chrome|Chromium)\/(\d+)/.exec(ua) || [])[1];
  if (v && v < 100) return 'старый браузер (Chrome ' + v + ' < 100)';
  const w = weakReason(devInfo()); if (w) return 'слабое устройство: ' + w;
  if (!(window.CSS && CSS.supports && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')))) return 'браузер без backdrop-filter';
  return '';
}
export function refractSupported() { return !unsupportedReason(); }
const devInfo = () => { const n = navigator; return { mem: +n.deviceMemory || 0, cores: +n.hardwareConcurrency || 0, lite: !!(html && html.classList.contains('lite')) }; };
export const devClass = () => deviceClass(devInfo());
const mq = (q) => { try { return !!window.matchMedia(q).matches; } catch { return false; } };
const calm = () => !mq('(prefers-reduced-motion: reduce)') && !mq('(prefers-reduced-transparency: reduce)');
const calmWhy = () => (mq('(prefers-reduced-motion: reduce)') ? 'система просит уменьшить движение' : mq('(prefers-reduced-transparency: reduce)') ? 'система просит уменьшить прозрачность' : '');

// Состояние для экрана настроек и журнала: {on, reason, count, class, strength}
export function refractStatus() {
  const cls = html ? devClass() : '', count = active.size;
  let reason = unsupportedReason();
  if (!reason && html) {
    if (!html.hasAttribute('data-glass')) reason = 'стекло выключено';
    else if (html.classList.contains('lite')) reason = 'экономия (html.lite)';
    else if (calmWhy()) reason = calmWhy();
    else if (!html.hasAttribute('data-lg')) reason = 'выключено переключателем';
    else if (!started) reason = 'ещё не запущено';
  }
  return { on: !reason, reason, count, class: cls, strength };
}
let statusLogged = false;
function logStatusOnce() { // правило 15: один раз при старте — что решили и на чём (устройство, WebView, память, ядра)
  if (statusLogged || typeof navigator === 'undefined') return; statusLogged = true;
  const st = refractStatus(), n = navigator, ua = (n.userAgent || '').replace(/^Mozilla\/5\.0 /, '').slice(0, 110);
  log('glass', 'преломление при старте: ' + (st.on ? 'работает' : 'выключено — ' + st.reason) + ' · класс ' + (st.class || '?') + ' · сила ' + strength + ' · память ' + (n.deviceMemory || 'не сообщается') + ' ГБ · ядер ' + (n.hardwareConcurrency || 'не сообщается') + ' · ' + ua, st.on || /переключател|стекло выключено|ещё не запущено/.test(st.reason) ? 'i' : 'w');
}
export function setRefractStrength(v) {
  const nv = normStrength(v); if (nv === strength) return;
  strength = nv; if (started) schedule(0);
}

export function setRefract(on) {
  if (!html) return;
  const want = !!on && refractSupported() && calm() && !html.classList.contains('lite') && html.hasAttribute('data-glass');
  if (want) { if (!html.hasAttribute('data-lg')) html.setAttribute('data-lg', ''); } else if (html.hasAttribute('data-lg')) html.removeAttribute('data-lg');
}

// ---------- карты ----------
// «Преломление 4: по лаборатории» (docs/glass/lab/README.md): карта смещения = сгиб кромки A·(1−t)^γ + линза ТЕЛА (смещение к центру
// 0.075·r по всему телу: фон под элементом чуть увеличен). Карта света: линия 1.5 px, Френель (1−t)^2.6 (кромка ярче), внутренняя тень
// ≈ 1.3 фаски по тёмной стороне и молочность интерьера (тёплая белая заливка 7 %). Карты считаются в 2× (devicePixelRatio ≥ 1.5),
// кромка сглажена (покрытие по расстоянию до края) и 8-битная карта смещения «раструшена» — без ступенек на больших радиусах.
function sdRound(px, py, w, h, r) {
  const qx = Math.abs(px - w / 2) - (w / 2 - r), qy = Math.abs(py - h / 2) - (h / 2 - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
  let gx, gy;
  if (qx > 0 || qy > 0) { gx = Math.sign(px - w / 2) * ox; gy = Math.sign(py - h / 2) * oy; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; }
  else if (qx > qy) { gx = Math.sign(px - w / 2); gy = 0; } else { gx = 0; gy = Math.sign(py - h / 2); }
  return { dist, gx, gy };
}
const LX = -0.6, LY = -0.8;
const dither = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n) - 0.5; }; // ±0.5 уровня
// w, h, radius, bezel — в CSS px; S — масштаб карты; peak — A в px (уже с учётом силы/матового); body — k линзы тела (доля от r)
function makeMaps(w, h, radius, bezel, peak, sp, frost, S, body, milk) {
  const W = Math.round(w * S), H = Math.round(h * S), r = radius * S, bz = bezel * S, A = peak * S, kb = body;
  const maxD = A + kb * Math.hypot(W / 2, H / 2) + 1e-6;
  const mk = () => { const c = doc.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cd = mk(), cs = mk();
  const id = cd.getContext('2d').createImageData(W, H), is = cs.getContext('2d').createImageData(W, H);
  const lineK = frost ? 0 : 1, washK = frost ? 0.4 : 1, shadowEnd = bz * 1.3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const { dist, gx, gy } = sdRound(x + 0.5, y + 0.5, W, H, r);
    const depth = -dist, cov = Math.max(0, Math.min(1, depth / (0.9 * S) + 0.5)); // покрытие края (антиалиас)
    let vx = -(x + 0.5 - W / 2) * kb, vy = -(y + 0.5 - H / 2) * kb; // линза тела: к центру
    let cr = 255, cg = 252, cb = 246, a = milk * 255 * (1.2 - 0.4 * ((x / W + y / H) / 2)); // молочность: теплее, чуть светлее к верхнему левому
    if (depth > 0 && depth < bz) {
      const t = depth / bz, m = foldAt(t, sp.gamma) * A; vx -= gx * m; vy -= gy * m;
      const k = gx * LX + gy * LY, kp = Math.max(k, 0), kn = Math.max(-k, 0);
      const e1 = (depth / S - 1.0) / 0.8, line = Math.exp(-e1 * e1) * lineK * cov;   // тонкая яркая линия ≈ 1.5 px
      const fres = fresnelAt(t) * washK;                                              // Френель: чем ближе к краю, тем светлее
      const wide = 0.3 * fres * (0.35 + 0.9 * kp) + 0.12 * fres * kn;
      const lit = Math.min(1, line * (0.25 + 0.75 * kp) + line * 0.35 * kn + wide);
      const sh = 0.3 * kn * Math.pow(Math.max(0, 1 - depth / shadowEnd), 1.4) * Math.min(1, depth / (1.5 * S));
      if (sh > lit * 0.6) { cr = cg = cb = 10; a = 255 * sh; } else a = 255 * (1 - (1 - a / 255) * (1 - lit));
    } else if (depth >= bz && depth < shadowEnd) { // хвост внутренней тени
      const kn = Math.max(-(gx * LX + gy * LY), 0), sh = 0.3 * kn * Math.pow(Math.max(0, 1 - depth / shadowEnd), 1.4);
      if (sh > 0) { cr = cg = cb = 10; a = 255 * sh; }
    } else if (depth <= 0) { a = 0; vx = vy = 0; }
    const dz = dither(x, y);
    id.data[o] = Math.max(0, Math.min(255, 128 + vx / maxD * 127 + dz)); id.data[o + 1] = Math.max(0, Math.min(255, 128 + vy / maxD * 127 + dz)); id.data[o + 2] = 128; id.data[o + 3] = 255;
    is.data[o] = cr; is.data[o + 1] = cg; is.data[o + 2] = cb; is.data[o + 3] = Math.min(255, a);
  }
  cd.getContext('2d').putImageData(id, 0, 0); cs.getContext('2d').putImageData(is, 0, 0);
  return { disp: cd.toDataURL(), spec: cs.toDataURL(), scale: 2 * maxD / S };
}

// ---------- фильтры (кэш по ключу) ----------
let svg = null; const cache = lruCache(); // key -> {id, node}; давнее вытесняется (glassutil.js)
const specK = (sv = strength) => { // сила блика по теме и силе преломления: на тёмном мягче, на светлом ярче (белый на светлом и так слабее виден)
  const th = html.getAttribute('data-theme');
  const dark = th === 'dark' || th === 'oled' || (!th && mq('(prefers-color-scheme: dark)'));
  return (dark ? 0.75 : 1.15) * strengthParams(sv).spec;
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
const frostNow = () => !!html && html.getAttribute('data-gmode') === 'frost'; // «Матовое»: кромка мягче, без яркой линии
function filterFor(w, h, r, big, ca) {
  const fr = frostNow(), key = lgKey(w, h, r, big, ca, strength, fr);
  let e = cache.get(key); // get освежает ключ
  if (e) return e;
  const bezel = bezelFor(w, h, big, strength), peak = peakFor(bezel, big, strength) * (fr ? 0.5 : 1);
  const t0 = performance.now();
  const m = makeMaps(w, h, r, bezel, peak, strengthParams(strength), fr, mapScale(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1), bodyFor(big, strength, fr), milkFor(fr));
  const id = 'lg-' + key;
  const host = container();
  const dm = (sc, res) => `<feDisplacementMap in="SourceGraphic" in2="d" scale="${sc.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
  const ch = (res, mx) => `<feColorMatrix in="${res}0" type="matrix" values="${mx}" result="${res}"/>`;
  const refr = ca // хроматическая аберрация: три смещения с чуть разной силой, каналы склеиваются обратно (дороже в 3 раза)
    ? dm(m.scale * 0.92, 'r0') + dm(m.scale, 'g0') + dm(m.scale * 1.12, 'b0') +
      ch('r', '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch('g', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch('b', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0') +
      '<feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/><feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="refr"/>'
    : dm(m.scale, 'refr');
  host.insertAdjacentHTML('beforeend',
    `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
    `<feImage href="${m.disp}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="d"/>` + refr +
    `<feImage href="${m.spec}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="s0"/>` +
    `<feComponentTransfer in="s0" result="s"><feFuncA type="linear" slope="${specK(strength)}"/></feComponentTransfer>` +
    `<feComposite in="s" in2="refr" operator="over"/></filter>`);
  e = { id, node: host.lastElementChild, s: strength };
  cache.set(key, e);
  cache.trim(CACHE_MAX, (old) => inUse(old.id), (old) => old.node.remove());
  const ms = Math.round(performance.now() - t0);
  if (ms > 120) log('glass', 'карта преломления ' + w + 'x' + h + ' заняла ' + ms + ' мс', 'w');
  return e;
}
const inUse = (id) => { for (const el of active.keys()) if (el.style.getPropertyValue('--lg-f') === 'url(#' + id + ')') return true; return false; };
function retintAll() { if (!cache.size) return; cache.values().forEach((e) => { const k = specK(e.s); e.node.querySelectorAll('feFuncA').forEach((f) => f.setAttribute('slope', k)); }); }

// ---------- цели ----------
const active = new Map(); // el -> ключ фильтра
const seenEls = new Set(); // кандидаты под IntersectionObserver
const visible = new Set(); // кандидаты в окне
let ro = null, io = null, timer = 0, busyUntil = 0, mo = null, hmo = null, started = false;
const onResize = () => schedule(300);
const qBig = BIG_SEL.join(','), qSmall = SMALL_SEL.join(','), q = qBig + ',' + qSmall;

function measure(el, big) {
  const rc = el.getBoundingClientRect();
  if (rc.width < 24 || rc.height < 24 || rc.width * rc.height > MAX_AREA) return null;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  if (!big && cs.backgroundImage === 'none' && alphaOf(cs.backgroundColor) > 0.85) return null; // плотная заливка — под ней фона не видно
  const rd = (v) => Math.max(STEP, Math.round(v / STEP) * STEP);
  const w = rd(rc.width), h = rd(rc.height);
  const r0 = parseFloat(cs.borderTopLeftRadius) || 0;
  return { w, h, r: Math.min(rd(r0), Math.floor(Math.min(w, h) / 2)), rc };
}
// Линза у предка (или любое размытие/фильтр) делает предка «корнем фона»: фон под потомком — лишь его собственная заливка, искажать нечего
function rootedAbove(el) {
  for (let p = el.parentElement; p && p !== doc.body; p = p.parentElement) {
    if (p.hasAttribute('data-lg-on')) return true;
    const c = getComputedStyle(p);
    if ((c.backdropFilter && c.backdropFilter !== 'none') || (c.filter && c.filter !== 'none')) return true;
  }
  return false;
}
function inList(el) {
  const par = el.parentElement; if (!par || el.matches('.tcard2')) return false; // плитки инструментов — сетка из ≤ 12 плиток, не список
  let n = 0; for (const c of par.children) if (c.matches(qSmall)) n++;
  return listLike(n);
}
function drop(el) { active.delete(el); el.removeAttribute('data-lg-on'); el.removeAttribute('data-lg-sm'); el.style.removeProperty('--lg-f'); if (ro) ro.unobserve(el); }
function watchCandidates() { // новые кандидаты — под IntersectionObserver; ушедшие из документа — снять
  for (const el of seenEls) if (!el.isConnected) { seenEls.delete(el); visible.delete(el); if (io) io.unobserve(el); if (active.has(el)) drop(el); }
  doc.querySelectorAll(q).forEach((el) => { if (!seenEls.has(el)) { seenEls.add(el); if (io) io.observe(el); } });
}

function sync() {
  timer = 0;
  if (!html.hasAttribute('data-lg')) return;
  if (performance.now() < busyUntil) { schedule(); return; } // жест или прокрутка — позже
  const t0 = performance.now();
  const cls = devClass(), bud = budgetFor(cls, level);
  watchCandidates();
  const vw = innerWidth, vh = innerHeight, items = [];
  for (const el of seenEls) {
    if (!visible.has(el)) continue;
    const bigSel = el.matches(qBig), prio = bigSel ? BIG_SEL.findIndex((s) => el.matches(s)) : 0;
    if (!bigSel && (bud.small === 0 || el.hasAttribute('data-lg-skip'))) continue;
    if (bigSel && bud.big === 0) continue;
    const rc = el.getBoundingClientRect();
    if (rc.bottom < 0 || rc.top > vh || rc.right < 0 || rc.left > vw) continue;
    items.push({ id: el, big: bigSel || rc.width * rc.height > BIG_AREA, order: prio, dist: Math.hypot(rc.left + rc.width / 2 - vw / 2, rc.top + rc.height / 2 - vh * 0.72), keep: active.has(el), bigSel });
  }
  // с запасом: проверяем по порядку выбора, пока бюджет не набран (дорогие проверки — предки, список — только у выбранных)
  const order = pickTargets(items, { big: bud.big * 3, small: bud.small * 3 });
  const want = []; let nb = 0, ns = 0;
  for (const el of order) {
    const it = items.find((i) => i.id === el);
    if (it.big ? nb >= bud.big : ns >= bud.small) continue;
    const m = measure(el, it.bigSel); if (!m) continue;
    if (!it.bigSel && (inList(el) || rootedAbove(el))) continue;
    if (it.bigSel && rootedAbove(el)) continue;
    want.push([el, m, it]); if (it.big) nb++; else ns++;
  }
  const keep = new Set(want.map((x) => x[0]));
  for (const el of [...active.keys()]) if (!keep.has(el)) drop(el);
  const ca = cls === 'high';
  let built = 0;
  for (const [el, m, it] of want) {
    const big = it.bigSel || it.big, withCa = ca && it.bigSel && m.rc.width * m.rc.height >= 20000;
    const key = lgKey(m.w, m.h, m.r, big, withCa, strength, frostNow());
    if (active.get(el) === key) continue;
    if (!cache.has(key) && performance.now() - t0 > BUILD_MS) { schedule(60); continue; } // не копим долгий кадр: остальное — следующим проходом
    try {
      const f = filterFor(m.w, m.h, m.r, big, withCa); built++;
      el.style.setProperty('--lg-f', 'url(#' + f.id + ')');
      el.setAttribute('data-lg-on', ''); if (big) el.removeAttribute('data-lg-sm'); else el.setAttribute('data-lg-sm', ''); // малые в «Матовом» — размытие слабее (цена кадра)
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
  let frames = [], long = 0, last = 0, t0 = 0, po = null, reported = false;
  try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 100) long++; }); po.observe({ type: 'long-animation-frame', buffered: false }); } catch { po = null; }
  const finish = () => { if (po) po.disconnect(); guardOn = false; };
  // ступенчато: сначала снимаем малые элементы (панели остаются), потом всё; каждая ступень — запись в журнал (правило 15)
  const verdict = (why, med, ref) => {
    if (!why) { if (!reported) { reported = true; log('glass', 'преломление включено, кадры в норме (' + active.size + ' эл., ступень ' + level + ', класс ' + devClass() + ', медиана ' + med.toFixed(1) + ' мс при ≈ ' + Math.round(1000 / ref) + ' Гц)'); } finish(); return; }
    level = nextLevel(level);
    if (level >= 2) {
      failed = true; failedWhy = why; setRefract(false); finish();
      log('glass', 'преломление выключено до перезапуска: ' + why, 'w');
    } else {
      log('glass', 'ступень 1: малые элементы без преломления, панели остаются: ' + why, 'w');
      schedule(0); frames = []; long = 0; last = 0; t0 = 0; setTimeout(() => requestAnimationFrame(tick), 600); // проверим ещё раз уже без малых
    }
  };
  const tick = (t) => {
    if (!html.hasAttribute('data-lg')) { finish(); return; }
    if (doc.hidden) { frames.length = 0; t0 = 0; last = 0; requestAnimationFrame(tick); return; }
    if (!t0) t0 = t;
    if (last) frames.push(t - last);
    last = t;
    if (t - t0 < 3000) { requestAnimationFrame(tick); return; }
    const s = frames.slice().sort((a, b) => a - b), med = s[s.length >> 1] || 0;
    const ref = s[Math.floor(s.length * 0.1)] || 16.7; // самые быстрые кадры ≈ частота экрана: на 30 Гц (экономия) порог выше, откат не срабатывает ложно
    if (med > frameLimit(ref)) verdict('медиана кадра ' + med.toFixed(1) + ' мс при частоте экрана ≈ ' + Math.round(1000 / ref) + ' Гц (ступень ' + level + ')', med, ref);
    else if (long >= 3) verdict('длинных кадров > 100 мс: ' + long + ' (ступень ' + level + ')', med, ref);
    else verdict('', med, ref);
  };
  // меряем на первом касании/прокрутке (там нагрузка), но не позже чем через 10 с
  let go = false; const once = () => { if (go) return; go = true; removeEventListener('pointerdown', once, true); removeEventListener('scroll', once, true); setTimeout(() => requestAnimationFrame(tick), 50); };
  addEventListener('pointerdown', once, true); addEventListener('scroll', once, true);
  setTimeout(once, 10000);
}

// ---------- запуск / остановка ----------
function on() {
  if (started) return; started = true;
  container();
  ro = new ResizeObserver(() => schedule(300));
  io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); } schedule(); });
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
  if (mo) mo.disconnect(); if (ro) ro.disconnect(); if (io) io.disconnect(); io = null; seenEls.clear(); visible.clear();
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
  hmo = new MutationObserver((ms) => { if (ms.some((m) => m.attributeName === 'data-theme')) retintAll(); if (ms.some((m) => m.attributeName === 'data-gmode') && started) schedule(0); check(); });
  hmo.observe(html, { attributes: true, attributeFilter: ['data-lg', 'data-glass', 'data-theme', 'data-gmode', 'class'] });
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retintAll); } catch { /* старый WebView */ }
  check();
  setTimeout(logStatusOnce, 2500);
}
if (html) { if (doc.body) watch(); else if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', watch, { once: true }); }
