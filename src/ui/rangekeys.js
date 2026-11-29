// Диапазон на мини-пианино (слово автора 29.11.2026): маленькая клавиатура на 3–6 октав, на ней подсвечен диапазон от клавиши до
// клавиши (арпеджиатор, глайдер). Жесты: края тянутся независимо (ручки), середину можно перетащить целиком (сдвиг),
// касание вне диапазона переносит ближайший край; чипы «1 / 2 / 3 окт.» и кнопки −/+ на ±1 полутон — для точности.
// Подписи — только у до (C2, C3…). Полоса не занимает край экрана: у неё свои внутренние отступы, жест «Назад» не мешается.
// Логика (границы, сдвиг, попадание в клавишу) — чистые функции без DOM (tests/rangekeys.test.js); разметка — строкой,
// касания — делегированием на корне окна (окно настроек перерисовывается целиком, поэтому состояние живёт в разметке).
import './rangekeys.css';

export const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const WI = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // номер белой клавиши в октаве для каждого полутона
export const LIM = { min: 24, max: 96, span: 7 }; // C1…C7; диапазон не уже квинты

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Диапазон в пределах: края внутри min…max, ширина не меньше span
export function clampRange(lo, hi, lim = LIM) {
  lo = Math.round(lo); hi = Math.round(hi);
  lo = clamp(lo, lim.min, lim.max - lim.span);
  hi = clamp(hi, lo + lim.span, lim.max);
  return { lo, hi };
}
// Тянут край: другой остаётся на месте, ширина не уже span; край упирается в него, а не перескакивает
export function dragEdge(r, edge, m, lim = LIM) {
  m = Math.round(m);
  return edge === 'lo' ? { lo: clamp(m, lim.min, r.hi - lim.span), hi: r.hi } : { lo: r.lo, hi: clamp(m, r.lo + lim.span, lim.max) };
}
// Двигают весь диапазон: ширина сохраняется, упирается в пределы
export function shiftRange(r, delta, lim = LIM) {
  const w = r.hi - r.lo, lo = clamp(r.lo + Math.round(delta), lim.min, lim.max - w);
  return { lo, hi: lo + w };
}
// Чип «N окт.»: от нижней ноты вверх; не помещается — диапазон сдвигается вниз
export function octRange(r, octs, lim = LIM) {
  const w = Math.min(12 * octs, lim.max - lim.min), hi = Math.min(lim.max, r.lo + w);
  return { lo: hi - w, hi };
}
// Кнопки −/+: край на полутон
export function nudgeEdge(r, edge, d, lim = LIM) { return dragEdge(r, edge, (edge === 'lo' ? r.lo : r.hi) + d, lim); }

// Видимые клавиши: от до (from) до до (to), 3–6 октав; диапазон с запасом в октаву, не выходя за пределы
export function viewOf(lo, hi, lim = LIM) {
  const c = (m) => Math.floor(m / 12) * 12, top = (m) => Math.ceil(m / 12) * 12;
  let from = Math.max(c(lim.min), c(lo) - 12), to = Math.min(top(lim.max), top(hi) + 12);
  while ((to - from) / 12 < 3) { if (to + 12 <= top(lim.max)) to += 12; else if (from - 12 >= c(lim.min)) from -= 12; else break; }
  while ((to - from) / 12 > 6) { if (to - top(hi) >= c(lo) - from) to -= 12; else from += 12; }
  return { from, to };
}
// Белых клавиш в окне (включая верхнюю до)
export const whiteCount = (v) => ((v.to - v.from) / 12) * 7 + 1;
const BW = 0.62; // ширина чёрной в долях белой
// Левый и правый край клавиши m на оси 0…1; чёрная — узкая, на стыке белых
export function keyEdges(m, v) {
  const W = whiteCount(v), k = m - v.from, wi = Math.floor(k / 12) * 7 + WI[((k % 12) + 12) % 12];
  if (!isBlack(m)) return [wi / W, (wi + 1) / W];
  const c = (wi + 1) / W; // центр чёрной — правый край белой слева от неё
  return [c - (BW / 2) / W, c + (BW / 2) / W];
}
// Какая клавиша под точкой: u — доля ширины 0…1, y — доля высоты 0…1 (верх 0); чёрные — в верхних 60 %
export function keyAt(u, y, v) {
  const W = whiteCount(v), x = clamp(u, 0, 0.999999) * W, wi = Math.floor(x), fr = x - wi;
  let m = v.from + 12 * Math.floor(wi / 7) + WHITE_PCS[wi % 7];
  if (y < 0.6) {
    if (fr < BW / 2 && isBlack(m - 1) && m - 1 >= v.from) m -= 1;
    else if (fr > 1 - BW / 2 && isBlack(m + 1) && m + 1 <= v.to) m += 1;
  }
  return clamp(m, v.from, v.to);
}

/* ---------- разметка ---------- */

// o: { id, lo, hi, lim, label, t: { lo, hi, oct(n), octs, less, more, aria } } — строки готовит вызывающий (своя i18n)
export function rangeKeysHTML(o) {
  const lim = o.lim || LIM, v = viewOf(o.lo, o.hi, lim), T = o.t;
  let keys = '', blacks = '';
  for (let m = v.from; m <= v.to; m++) {
    const [a, b] = keyEdges(m, v), st = 'left:' + (a * 100).toFixed(3) + '%;width:' + ((b - a) * 100).toFixed(3) + '%';
    if (isBlack(m)) blacks += '<i class="rk-b" data-m="' + m + '" style="' + st + '"></i>';
    else keys += '<i class="rk-w" data-m="' + m + '" style="' + st + '">' + (m % 12 === 0 ? '<b>' + noteName(m) + '</b>' : '') + '</i>';
  }
  const btn = (act, txt, aria) => '<button class="rk-btn" data-rk-act="' + act + '" aria-label="' + aria + '">' + txt + '</button>';
  const edge = (e, name) => '<div class="rk-e">' + btn(e + '-', '−', T.less + ' · ' + name) + '<span class="rk-v"><small>' + name + '</small><b class="num" data-rk-v="' + e + '">' + noteName(e === 'lo' ? o.lo : o.hi) + '</b></span>' + btn(e + '+', '+', T.more + ' · ' + name) + '</div>';
  return '<div class="rk" data-rk="' + o.id + '" data-lo="' + o.lo + '" data-hi="' + o.hi + '" data-from="' + v.from + '" data-to="' + v.to + '" data-min="' + lim.min + '" data-max="' + lim.max + '" data-span="' + lim.span + '" role="group" aria-label="' + (o.label || '') + '">' +
    '<div class="rk-kb" role="slider" tabindex="0" aria-label="' + T.aria + '" aria-valuemin="' + lim.min + '" aria-valuemax="' + lim.max + '" aria-valuenow="' + o.lo + '" aria-valuetext="' + noteName(o.lo) + '–' + noteName(o.hi) + '"><div class="rk-keys">' + keys + blacks +
    '<div class="rk-band"><u class="rk-h l"></u><u class="rk-h r"></u></div></div></div>' +
    '<div class="rk-row">' + edge('lo', T.lo) + '<div class="rk-octs" role="group" aria-label="' + T.octs + '">' + [1, 2, 3].map((n) => '<button class="rk-oct" data-rk-act="oct' + n + '" aria-label="' + T.oct(n) + '">' + T.oct(n) + '</button>').join('') + '</div>' + edge('hi', T.hi) + '</div></div>';
}

// Нарисовать диапазон на месте (без перерисовки окна: палец ведёт ручку)
export function paintRange(rk, lo, hi) {
  const v = { from: +rk.dataset.from, to: +rk.dataset.to };
  rk.dataset.lo = lo; rk.dataset.hi = hi;
  rk.querySelectorAll('[data-m]').forEach((k) => { const m = +k.dataset.m; k.classList.toggle('in', m >= lo && m <= hi); k.classList.toggle('edge', m === lo || m === hi); });
  const band = rk.querySelector('.rk-band'), a = keyEdges(lo, v)[0], b = keyEdges(hi, v)[1];
  if (band) { band.style.left = (a * 100) + '%'; band.style.width = ((b - a) * 100) + '%'; }
  const L = rk.querySelector('[data-rk-v="lo"]'), H = rk.querySelector('[data-rk-v="hi"]');
  if (L) L.textContent = noteName(lo);
  if (H) H.textContent = noteName(hi);
  const kb = rk.querySelector('.rk-kb');
  if (kb) { kb.setAttribute('aria-valuenow', lo); kb.setAttribute('aria-valuetext', noteName(lo) + '–' + noteName(hi)); }
  rk.querySelectorAll('[data-rk-act^="oct"]').forEach((b2) => b2.classList.toggle('on', hi - lo === 12 * +b2.dataset.rkAct.slice(3)));
}

// Нарисовать все диапазоны внутри корня (после перерисовки окна)
export function paintAll(root) { root.querySelectorAll('[data-rk]').forEach((rk) => paintRange(rk, +rk.dataset.lo, +rk.dataset.hi)); }

// Подключить к корню окна (один раз на корень). on(id, lo, hi, final) — на каждом шаге (final — отпустили палец или нажали кнопку):
// вызывающий сохраняет значения и правит звук параметрами, окно не перерисовывает, пока палец ведёт ручку
const bound = new WeakSet();
export function bindRangeKeys(root, on) {
  if (bound.has(root)) return;
  bound.add(root);
  let drag = null;
  const rkOf = (e) => e.target.closest && e.target.closest('[data-rk]');
  const lim = (rk) => ({ min: +rk.dataset.min, max: +rk.dataset.max, span: +rk.dataset.span });
  const cur = (rk) => ({ lo: +rk.dataset.lo, hi: +rk.dataset.hi });
  const view = (rk) => ({ from: +rk.dataset.from, to: +rk.dataset.to });
  const apply = (rk, r, final) => { paintRange(rk, r.lo, r.hi); on(rk.dataset.rk, r.lo, r.hi, final); };
  const yOf = (e, box) => clamp((e.clientY - box.top) / box.height, 0, 1);
  root.addEventListener('pointerdown', (e) => {
    const kb = e.target.closest && e.target.closest('.rk-kb'), rk = kb && rkOf(e);
    if (!kb || !rk || (e.button != null && e.button > 0)) return;
    const box = kb.getBoundingClientRect(), x = e.clientX - box.left, v = view(rk), r = cur(rk), W = whiteCount(v);
    const ex = (m, side) => keyEdges(m, v)[side] * box.width;
    const dLo = Math.abs(x - ex(r.lo, 0)), dHi = Math.abs(x - ex(r.hi, 1));
    let mode;
    if (Math.min(dLo, dHi) <= 22) mode = dLo === dHi ? (x < (ex(r.lo, 0) + ex(r.hi, 1)) / 2 ? 'lo' : 'hi') : dLo < dHi ? 'lo' : 'hi';
    else if (x > ex(r.lo, 0) && x < ex(r.hi, 1)) mode = 'shift';
    else mode = x < ex(r.lo, 0) ? 'lo' : 'hi'; // касание вне диапазона: ближайший край прыгает на клавишу
    drag = { rk, kb, mode, id: e.pointerId, x0: x, r0: r, box, v, lim: lim(rk), px: box.width / (W * 12 / 7) };
    try { kb.setPointerCapture(e.pointerId); } catch { /* */ }
    e.preventDefault();
    if (mode !== 'shift') apply(rk, dragEdge(r, mode, keyAt(x / box.width, yOf(e, box), v), drag.lim), false);
    kb.classList.add('drag');
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = e.clientX - drag.box.left;
    if (drag.mode === 'shift') apply(drag.rk, shiftRange(drag.r0, (x - drag.x0) / drag.px, drag.lim), false);
    else apply(drag.rk, dragEdge(cur(drag.rk), drag.mode, keyAt(x / drag.box.width, yOf(e, drag.box), drag.v), drag.lim), false);
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    d.kb.classList.remove('drag');
    on(d.rk.dataset.rk, +d.rk.dataset.lo, +d.rk.dataset.hi, true);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-rk-act]'), rk = b && rkOf(e);
    if (!b || !rk) return;
    const a = b.dataset.rkAct, r = cur(rk), l = lim(rk), d = a[2] === '+' ? 1 : -1;
    apply(rk, a.startsWith('oct') ? octRange(r, +a.slice(3), l) : nudgeEdge(r, a.startsWith('lo') ? 'lo' : 'hi', d, l), true);
  });
  // клавиатура и экранный чтец: стрелки двигают нижний край, с Shift — верхний
  root.addEventListener('keydown', (e) => {
    const kb = e.target.closest && e.target.closest('.rk-kb'), rk = kb && rkOf(e);
    if (!kb || !rk || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    apply(rk, nudgeEdge(cur(rk), e.shiftKey ? 'hi' : 'lo', e.key === 'ArrowRight' ? 1 : -1, lim(rk)), true);
  });
}
