// «Жидкое стекло» — движок преломления кромки (docs/glass/00-concept.md, 02-web-techniques.md).
// backdrop-filter: url(#фильтр) = карта смещения (закон Снеллиуса, squircle) + блик по кромке. Только Chromium.
// Карты рисуются в canvas один раз на размер и кэшируются; фильтры пересобираются только при смене округлённого
// размера и не во время жеста. Бюджет по классу устройства (glassutil.js): слабое — выключено; обычное — до 3 панелей и 10 малых
// (кнопки, значки, плитки), только видимые (IntersectionObserver); строки списков и потомки линз/размытия — не преломляются.
// Откат по кадрам ступенчатый: сначала снимаются малые, потом всё (с записью в журнал).
// Включается атрибутом html[data-lg] (ставит applyGlass в core/settings.js); при просадке кадров снимает его сам.
import { log } from '../core/log.js';
import { relevantRecords, lruCache, deviceClass, weakReason, budgetFor, nextLevel, pickTargets, listLike, alphaOf, bezelFor, peakFor, bodyFor, milkFor, mapScale, mapDim, mapRadius, mapKey, lgKey, normStrength, strengthParams, BIG_AREA, GUARD, guardReady, judgeWindow, guardStep, retryDue, frameLimit } from './glassutil.js';
import * as gb from './glassbuild.js';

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
  if (failed) return 'откат по кадрам: ' + (failedWhy || 'кадры просели') + (retried ? ' (до перезапуска)' : ' (повтор при покое)');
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
// Расчёт карт (смещение: сгиб кромки + линза тела; свет: линия, Френель, тень, молочность) — glassmap.js; строятся в рабочем потоке
// или порциями, кэшируются в памяти и в IndexedDB (glassbuild.js, glassstore.js). Здесь — только параметры и сборка фильтра.
function mapParams(w, h, r, big, area) {
  const fr = frostNow(), S = mapScale(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, area);
  const mw = mapDim(w), mh = mapDim(h), mr = mapRadius(r, mw, mh);
  const bezel = bezelFor(mw, mh, big, strength), peak = peakFor(bezel, big, strength) * (fr ? 0.5 : 1);
  return { mk: mapKey(mw, mh, mr, big, strength, fr, S), p: { w: mw, h: mh, radius: mr, bezel, peak, sp: strengthParams(strength), frost: fr, S, body: bodyFor(big, strength, fr), milk: milkFor(fr) } };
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
// Фильтр по готовой карте (дёшево: строка с адресом). Размер карты крупнее размера элемента на ≤ 4 %: feImage растягивает её (preserveAspectRatio=none)
function filterFor(key, w, h, ca, mk, m) {
  let e = cache.get(key); // get освежает ключ
  if (e) return e;
  const id = 'lg-' + key.replace(/[^\w-]/g, '_');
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
  e = { id, node: host.lastElementChild, s: strength, mk };
  cache.set(key, e);
  cache.trim(CACHE_MAX, (old) => inUse(old.id), (old) => old.node.remove());
  gb.trim(CACHE_MAX + 12, (k) => cache.values().some((f) => f.mk === k));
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
  const ca = cls === 'high', fr = frostNow(), wantKeys = new Set();
  let built = 0;
  for (const [el, m, it] of want) {
    const big = it.bigSel || it.big, withCa = ca && it.bigSel && m.rc.width * m.rc.height >= 20000;
    const mp = mapParams(m.w, m.h, m.r, big, m.w * m.h), key = lgKey(m.w, m.h, m.r, big, withCa, strength, fr) + '|' + mp.mk;
    wantKeys.add(mp.mk);
    if (active.get(el) === key) continue;
    let f = cache.get(key);
    if (!f) {
      const rec = gb.get(mp.mk);
      if (!rec) { gb.request(mp.mk, mp.p, () => schedule(0)); continue; } // карта строится без заморозки кадров; элемент пока с прежним размытием
      if (built && performance.now() - t0 > BUILD_MS) { schedule(60); continue; } // фильтры — по одному-двум за проход
    try { f = filterFor(key, m.w, m.h, withCa, mp.mk, rec); built++; } catch (e) { log('glass', 'не удалось собрать фильтр преломления ' + m.w + 'x' + m.h + ': ' + (e && e.message || e), 'w'); drop(el); continue; }
    }
    el.style.setProperty('--lg-f', 'url(#' + f.id + ')');
    el.setAttribute('data-lg-on', ''); if (big) el.removeAttribute('data-lg-sm'); else el.setAttribute('data-lg-sm', ''); // малые в «Матовом» — размытие слабее (цена кадра)
    if (!active.has(el) && ro) ro.observe(el);
    active.set(el, key);
  }
  gb.prune(wantKeys);
}
function schedule(ms = 220) { if (timer) return; timer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(sync, { timeout: 600 }) : sync()), ms); }
const touch = () => { busyUntil = performance.now() + 250; };
// Пауза преломления на время прокрутки — АДАПТИВНАЯ (журнал Honor 02.12.2026: на настоящем телефоне 15 элементов держат 16.7 мс на кадр, пауза не нужна;
// в моём headless-замере без GPU SVG-фильтр на движущихся карточках стоил 57 против 183 кадров за 4 с). По умолчанию искажение остаётся при прокрутке;
// если во время прокрутки медиана кадра хуже порога (frameLimit) — включается html.lg-pause: пока что-то движется и ещё 160 мс, у движущихся целей
// CSS снимает backdrop-filter; в покое искажение возвращается. Решение и числа — в журнал `glass`.
let movT = 0, scrollFr = [], scrollRaf = 0, scrollLast = 0, pauseEval = 0;
const scrollSample = (t) => {
  scrollRaf = 0;
  if (!html.classList.contains('lg-moving')) { scrollLast = 0; return; }
  if (scrollLast) scrollFr.push(t - scrollLast);
  scrollLast = t;
  if (scrollFr.length >= 36 && !html.classList.contains('lg-pause')) {
    const s2 = scrollFr.slice().sort((a, b) => a - b), med = s2[s2.length >> 1], ref = s2[Math.floor(s2.length * 0.1)] || 16.7;
    scrollFr = [];
    if (med > frameLimit(ref)) { html.classList.add('lg-pause'); log('glass', 'пауза преломления при прокрутке включена: медиана кадра ' + med.toFixed(1) + ' мс при ≈ ' + Math.round(1000 / ref) + ' Гц, эл. ' + active.size, 'w'); }
  }
  scrollRaf = requestAnimationFrame(scrollSample);
};
const moving = () => {
  busyUntil = performance.now() + 250;
  if (!html.classList.contains('lg-moving')) { html.classList.add('lg-moving'); scrollFr = []; scrollLast = 0; }
  if (!scrollRaf && !html.classList.contains('lg-pause')) scrollRaf = requestAnimationFrame(scrollSample);
  clearTimeout(movT); movT = setTimeout(() => html.classList.remove('lg-moving'), 160);
};

// ---------- авто-откат по кадрам ----------
// «Преломление 5» (02.12.2026, журнал Honor: карты по 140–200 мс на главном потоке + фоновая нагрузка после запуска были приняты
// за «телефон не тянет», стекло выключилось само). Теперь: меряем только в покое — не раньше 6 с после запуска и первого касания,
// не во время построения карт и ещё 1.5 с после; кадры > 250 мс — «аномалии запуска» (≥ 3 в окне — нагрузка приложения, не стекло:
// измерение переносится на 30 с); «плохо» — две подряд плохие окна по 3 с; после полного отката — одна повторная попытка через
// 2.5 мин, если 20 с нет касаний. Правила — в glassutil.js (чистые, проверяются тестами); каждое решение — в журнал с числами.
let guardOn = false, failedAt = 0, retried = false, lastInput = 0, retryT = 0, wish = true;
export function setRefractWish(v) { wish = v !== false; }
const markInput = () => { lastInput = performance.now(); };
const INPUT_EV = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
function guard() {
  if (guardOn) return; guardOn = true;
  let frames = [], last = 0, t0 = 0, rafId = 0, timerId = 0, badRun = 0, defers = 0, touched = false, stopped = false, reported = false;
  const restart = () => { frames = []; last = 0; t0 = 0; };
  const unbind = () => { removeEventListener('pointerdown', onTouch, true); removeEventListener('scroll', onTouch, true); };
  const onTouch = () => { touched = true; unbind(); };
  const finish = () => { stopped = true; guardOn = false; clearTimeout(timerId); cancelAnimationFrame(rafId); unbind(); };
  const again = (ms) => { restart(); clearTimeout(timerId); timerId = setTimeout(arm, ms); };
  const hz = (ref) => Math.round(1000 / ref);
  const fail = (info) => {
    level = nextLevel(level); badRun = 0;
    if (level >= 2) {
      failed = true; failedWhy = info; failedAt = performance.now(); html.removeAttribute('data-lg'); finish();
      if (retried) log('glass', 'преломление выключено до перезапуска (второй откат подряд): ' + info, 'w');
      else { log('glass', 'преломление выключено: ' + info + '; одна повторная попытка через ≈ 2.5 мин без касаний', 'w'); armRetry(); }
    } else {
      log('glass', 'ступень 1: малые элементы без преломления, панели остаются: ' + info, 'w');
      schedule(0); again(800); // проверим ещё раз уже без малых
    }
  };
  const tick = (t) => {
    if (stopped) return;
    if (!html.hasAttribute('data-lg')) { finish(); return; }
    if (doc.hidden || gb.busy() || gb.sinceIdle() < GUARD.calmAfterBuild) { again(500); return; } // фон или построение карт посреди окна — окно не считается
    if (!t0) t0 = t;
    if (last) frames.push(t - last);
    last = t;
    if (t - t0 < GUARD.win) { rafId = requestAnimationFrame(tick); return; }
    const j = judgeWindow(frames), st = guardStep(badRun, j.kind); badRun = st.badRun;
    const info = 'медиана кадра ' + j.med.toFixed(1) + ' мс (порог ' + j.limit.toFixed(1) + ') при ≈ ' + hz(j.ref) + ' Гц, кадров ' + j.n + ', аномалий > 250 мс: ' + j.anom + ', ступень ' + level + ', эл. ' + active.size;
    if (st.action === 'pass') { if (!reported) { reported = true; log('glass', 'преломление включено, кадры в норме: ' + info + ', класс ' + devClass()); } finish(); }
    else if (st.action === 'redo') again(500);
    else if (st.action === 'defer') {
      if (++defers > GUARD.deferMax) { log('glass', 'нагрузка приложения не уходит (' + info + '): стекло не винить, измерение прекращено', 'w'); finish(); return; }
      log('glass', 'аномалии кадров — это нагрузка приложения, не стекло (' + info + '): измерение через 30 с, попытка ' + defers, 'w'); again(GUARD.deferMs);
    } else if (st.action === 'again') { log('glass', 'окно плохое, 1 из 2 (' + info + '): меряем ещё раз', 'w'); again(300); }
    else fail('два окна подряд плохие: ' + info);
  };
  const arm = () => {
    if (stopped) return;
    if (!html.hasAttribute('data-lg')) { finish(); return; }
    if (!guardReady({ age: performance.now(), touched, building: gb.busy(), sinceBuild: gb.sinceIdle(), active: active.size })) { timerId = setTimeout(arm, 500); return; }
    restart(); rafId = requestAnimationFrame(tick);
  };
  addEventListener('pointerdown', onTouch, true); addEventListener('scroll', onTouch, true);
  timerId = setTimeout(arm, Math.max(300, GUARD.minAge - performance.now()));
}
// Повторная попытка после полного отката: один раз, при бездействии (retryDue); второй откат — до перезапуска
function armRetry() {
  lastInput = performance.now();
  INPUT_EV.forEach((ev) => addEventListener(ev, markInput, { passive: true, capture: true }));
  let tries = 0;
  const check = () => {
    retryT = 0;
    if (!failed || retried) return;
    if (++tries > 200) { INPUT_EV.forEach((ev) => removeEventListener(ev, markInput, true)); return; } // ≈ полчаса без покоя — не пробуем
    if (doc.hidden || !retryDue({ failedAt, now: performance.now(), lastInput, retried })) { retryT = setTimeout(check, 10000); return; }
    INPUT_EV.forEach((ev) => removeEventListener(ev, markInput, true));
    if (!wish || !html.hasAttribute('data-glass') || html.classList.contains('lite') || !calm()) { log('glass', 'повторная попытка отменена: настройки изменились (желание ' + wish + ')'); return; }
    retried = true; failed = false; failedWhy = ''; level = 0;
    log('glass', 'повторная попытка преломления: покой ' + Math.round((performance.now() - lastInput) / 1000) + ' с без касаний, ' + Math.round((performance.now() - failedAt) / 1000) + ' с после отката; карты уже в кэше');
    html.setAttribute('data-lg', '');
  };
  retryT = setTimeout(check, GUARD.retryMs);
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
  ['pointerdown', 'pointermove'].forEach((ev) => addEventListener(ev, touch, { passive: true, capture: true }));
  ['touchmove', 'wheel', 'scroll'].forEach((ev) => addEventListener(ev, moving, { passive: true, capture: true }));
  addEventListener('resize', onResize);
  schedule(0); guard();
}
function off() {
  if (!started) return; started = false;
  if (mo) mo.disconnect(); if (ro) ro.disconnect(); if (io) io.disconnect(); io = null; seenEls.clear(); visible.clear();
  ['pointerdown', 'pointermove'].forEach((ev) => removeEventListener(ev, touch, true));
  ['touchmove', 'wheel', 'scroll'].forEach((ev) => removeEventListener(ev, moving, true));
  clearTimeout(movT); cancelAnimationFrame(scrollRaf); scrollRaf = 0; html.classList.remove('lg-moving', 'lg-pause');
  removeEventListener('resize', onResize);
  for (const el of [...active.keys()]) drop(el);
  active.clear(); clearTimeout(timer); timer = 0;
  // фильтры и карты (data-URI холстов) не держим, пока стекло выключено — при включении соберутся заново
  cache.clear((e) => e.node.remove()); if (svg) { svg.remove(); svg = null; }
  gb.dispose(); // адреса карт, очередь, рабочий поток, база кэша — только пока стекло включено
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
