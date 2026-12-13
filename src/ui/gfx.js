// Графические регуляторы (слово автора 13.12.2026: «графика вместо крутилок»). Для вызывающих — как крутилка (ui/knob.js): внутри
// скрытые узлы-«посредники» с data-атрибутом вызывающего (data-dk…), свойством `value` и событиями input (на ходу) и change (отпустили),
// поэтому прежние обработчики работают без правок, звук не затронут. Касание и жесты: тяните; двойное касание — значение по умолчанию;
// стрелки — шаг. Виды: xy (две настройки одним касанием), vf (вертикальный движок), hs (ползунок), fc (кривая нарастания),
// sw (стерео-ширина), bd (полоса срезов низа/верха), mx (граница-баланс двух голосов).
import './gfx.css';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lang = () => (document.documentElement.lang || 'ru').slice(0, 2);
const num = (v, dec) => { const s = (+v).toFixed(dec); return lang() === 'en' ? s : s.replace('.', ','); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Посредник: невидимый узел со значением; p = { attr, k, v, min, max, step, def, role }
const proxy = (p) => '<i hidden class="gp" ' + (p.attr || 'data-dk') + '="' + p.k + '" data-r="' + (p.role || 'v') + '" data-kmin="' + p.min + '" data-kmax="' + p.max +
  '" data-kstep="' + (p.step || 0.01) + '" data-kdef="' + (p.def != null ? p.def : p.v) + '" data-kv="' + p.v + '"></i>';
const val = (el, r = 'v') => { const p = el.querySelector('.gp[data-r="' + r + '"]'); return p ? +p.dataset.kv : 0; };
const nrm = (p) => clamp((+p.dataset.kv - +p.dataset.kmin) / ((+p.dataset.kmax - +p.dataset.kmin) || 1), 0, 1);
const setP = (p, n, ev = 'input') => { // n — доля 0…1
  const min = +p.dataset.kmin, max = +p.dataset.kmax, st = +p.dataset.kstep || 0.01;
  const v = +clamp(Math.round((min + clamp(n, 0, 1) * (max - min)) / st) * st, min, max).toFixed(6);
  if (+p.dataset.kv === v && ev !== 'change') return false;
  p.dataset.kv = v; p.value = v; p.dispatchEvent(new Event(ev, { bubbles: true }));
  return true;
};
const P = (el, r) => el.querySelector('.gp[data-r="' + r + '"]');
const pct = (p) => Math.round(nrm(p) * 100) + '%';
const text = (p, o) => (o.fmt === 'pct' ? pct(p) : num(+p.dataset.kv, o.dec || 0) + (o.unit || ''));

/* ---------- разметка ---------- */
const shell = (type, cls, label, inner, extra = '') => '<div class="gx ' + cls + '" data-gx="' + type + '" role="group" tabindex="0" aria-label="' + esc(label) + '"' + extra + '>' + inner + '</div>';

// xy: p1 — по горизонтали (слева меньше), p2 — по вертикали (сверху больше). lbl: [лево, право, верх, низ]
export function xyHTML({ p1, p2, label, lbl, text }) {
  return shell('xy', 'gxy', label, proxy({ ...p1, role: 'x' }) + proxy({ ...p2, role: 'y' }) +
    '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(text || '') + '</b></div>' +
    '<div class="gxy-s" style="--x:' + ((p1.v - p1.min) / (p1.max - p1.min)).toFixed(4) + ';--y:' + (1 - (p2.v - p2.min) / (p2.max - p2.min)).toFixed(4) + '">' +
    '<i class="l"></i><i class="l v"></i><u class="a">' + esc(lbl[0]) + '</u><u class="b">' + esc(lbl[1]) + '</u><u class="c">' + esc(lbl[2]) + '</u><u class="d">' + esc(lbl[3]) + '</u><i class="dot"></i></div>', ' data-lbl="' + esc(lbl.join('|')) + '"');
}
// vf: вертикальный движок; o: { fmt:'pct'|'num', dec, unit }
export function vfHTML(p, label, o = { fmt: 'pct' }) {
  const n = (p.v - p.min) / (p.max - p.min);
  return shell('vf', 'gvf', label, proxy(p) + '<b class="gt">' + esc(text0(p, o)) + '</b><div class="gtr" style="--p:' + n.toFixed(4) + '"><i class="rail"></i><i class="fill"></i><i class="gh"></i></div><span>' + esc(label) + '</span>',
    ' data-fmt="' + (o.fmt || 'pct') + '" data-dec="' + (o.dec || 0) + '" data-unit="' + esc(o.unit || '') + '"');
}
// hs: горизонтальный ползунок с подписью и значением
export function hsHTML(p, label, o = { fmt: 'pct' }) {
  const n = (p.v - p.min) / (p.max - p.min);
  return shell('hs', 'ghs', label, proxy(p) + '<div class="gl"><span>' + esc(label) + '</span><b class="gt">' + esc(text0(p, o)) + '</b></div><div class="gtr" style="--p:' + n.toFixed(4) + '"><i class="rail"></i><i class="fill"></i><i class="gh"></i></div>',
    ' data-fmt="' + (o.fmt || 'pct') + '" data-dec="' + (o.dec || 0) + '" data-unit="' + esc(o.unit || '') + '"');
}
const text0 = (p, o) => (o.fmt === 'pct' ? Math.round((p.v - p.min) / (p.max - p.min) * 100) + '%' : num(p.v, o.dec || 0) + (o.unit || ''));

// Кривая нарастания (fc), стерео-ширина (sw), полоса срезов (bd), баланс двух голосов (mx) — рисуются SVG/HTML заново при движении
const INNER = {
  fc: (S) => { const x = 30 + S.n * 270, c = 6 + (x - 6) * 0.5, d = 'M6 76 C' + c.toFixed(1) + ' 76 ' + c.toFixed(1) + ' 14 ' + x.toFixed(1) + ' 14 L336 14';
    return '<svg viewBox="0 0 342 88" aria-hidden="true"><path d="' + d + ' L336 76 L6 76Z" class="ar"/><path d="' + d + '" class="ln"/><circle cx="' + x.toFixed(1) + '" cy="14" r="11" class="hd"/><text x="8" y="84" class="tx">' + esc(S.l[0]) + '</text><text x="334" y="84" class="tx" text-anchor="end">' + esc(S.l[1]) + '</text></svg>'; },
  sw: (S) => { const w = 14 + S.n * 130, a = 171 - w, b = 171 + w;
    return '<svg viewBox="0 0 342 72" aria-hidden="true"><line x1="171" y1="8" x2="171" y2="64" class="gl2"/><line x1="' + a.toFixed(1) + '" y1="36" x2="' + b.toFixed(1) + '" y2="36" class="ln soft"/><circle cx="' + a.toFixed(1) + '" cy="36" r="15" class="hd"/><circle cx="' + b.toFixed(1) +
      '" cy="36" r="15" class="hd"/><text x="' + a.toFixed(1) + '" y="41" class="tl" text-anchor="middle">' + esc(S.l[0]) + '</text><text x="' + b.toFixed(1) + '" y="41" class="tl" text-anchor="middle">' + esc(S.l[1]) + '</text></svg>'; },
  bd: (S) => { const a = 10 + S.lo * 130, b = 200 + S.hi * 132, pts = ['M6 84'].concat(S.lon ? ['L' + (a - 12).toFixed(1) + ' 84', 'L' + a.toFixed(1) + ' 26'] : ['L6 26'], S.hon ? ['L' + b.toFixed(1) + ' 26', 'L' + (b + 12).toFixed(1) + ' 84'] : ['L336 26', 'L336 84'], ['Z']).join(' ');
    return '<svg viewBox="0 0 342 96" aria-hidden="true"><path d="' + pts + '" class="ar ln"/><circle cx="' + a.toFixed(1) + '" cy="26" r="11" class="hd' + (S.lon ? '' : ' off') + '"/><circle cx="' + b.toFixed(1) + '" cy="26" r="11" class="hd' + (S.hon ? '' : ' off') + '"/><text x="8" y="92" class="tx">' + esc(S.l[0]) + '</text><text x="334" y="92" class="tx" text-anchor="end">' + esc(S.l[1]) + '</text></svg>'; },
  mx: (S) => { const m = Math.round(S.n * 100);
    return '<div class="a" style="width:' + (100 - m) + '%">' + esc(S.l[0]) + '</div><div class="b" style="width:' + m + '%">' + esc(S.l[1]) + '</div><i style="left:calc(' + (100 - m) + '% - 3px)"></i>'; }
};
const stateOf = (el) => {
  const t = el.dataset.gx, l = (el.dataset.lbl || '').split('|');
  if (t === 'bd') return { lo: nrm(P(el, 'lo')), hi: nrm(P(el, 'hi')), lon: el.dataset.lon === '1', hon: el.dataset.hon === '1', l };
  return { n: nrm(P(el, 'v')), l };
};
const draw = (el) => { const i = el.querySelector('.gi'); if (i) i.innerHTML = INNER[el.dataset.gx](stateOf(el)); };

const fext = (l, o) => ' data-lbl="' + esc(l.join('|')) + '" data-fmt="' + (o.fmt || 'pct') + '" data-dec="' + (o.dec || 0) + '" data-unit="' + esc(o.unit || '') + '"';
export function fcHTML(p, label, l, o) { // l: [слева, справа]; o — как у vf
  return shell('fc', 'gcv gfc', label, proxy(p) + '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(text0(p, o)) + '</b></div><div class="gi">' + INNER.fc({ n: (p.v - p.min) / (p.max - p.min), l }) + '</div>', fext(l, o));
}
export function swHTML(p, label, l, o = { fmt: 'pct' }) { // l: [левый, правый]
  return shell('sw', 'gcv gsw', label, proxy(p) + '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(text0(p, o)) + '</b></div><div class="gi">' + INNER.sw({ n: (p.v - p.min) / (p.max - p.min), l }) + '</div>', fext(l, o));
}
// bd: lo/hi — посредники частот; on: { lo, hi } — включены ли срезы; sw: { lo:'dlc', hi:'dhc' } — имена переключателей (data-sw) для change
export function bdHTML({ lo, hi, on, sw, label, l, text }) {
  const t = (p) => (p.v - p.min) / (p.max - p.min);
  return shell('bd', 'gcv gbd', label, proxy({ ...lo, role: 'lo' }) + proxy({ ...hi, role: 'hi' }) + '<i hidden class="gs" data-sw="' + sw.lo + '" data-r="slo"></i><i hidden class="gs" data-sw="' + sw.hi + '" data-r="shi"></i>' +
    '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(text) + '</b></div><div class="gi">' + INNER.bd({ lo: t(lo), hi: t(hi), lon: on.lo, hon: on.hi, l }) + '</div>', ' data-lon="' + (on.lo ? 1 : 0) + '" data-hon="' + (on.hi ? 1 : 0) + '" data-lbl="' + esc(l.join('|')) + '"');
}
// mx: p — доля второго голоса; names: [основной, второй]
export function mxHTML(p, names, hint) {
  return shell('mx', 'gmx', hint, proxy(p) + '<div class="gi mxs">' + INNER.mx({ n: (p.v - p.min) / (p.max - p.min), l: names }) + '</div>', ' data-lbl="' + esc(names.join('|')) + '"') + '<div class="ghint">' + esc(hint) + '</div>';
}

/* ---------- касания ---------- */
const bound = new WeakSet();
export function bindGfx(root, { onText = () => '' } = {}) { // onText(el) — подпись полосы срезов («70 Гц · выкл»)
  if (bound.has(root)) return;
  bound.add(root);
  let d = null, last = null;
  const find = (e) => e.target.closest && e.target.closest('.gx');
  const surf = (el) => el.querySelector('.gxy-s') || el.querySelector('.gtr') || el.querySelector('.gi');
  const fmtTxt = (el, r = 'v') => { const p = P(el, r), o = { fmt: el.dataset.fmt, dec: +el.dataset.dec, unit: el.dataset.unit }; return text(p, o); };
  const refresh = (el) => { // подпись значения у только что двинутого регулятора
    const t = el.dataset.gx, gt = el.querySelector('.gt'), p = el.querySelector('.gp');
    if (t === 'xy') { gt.textContent = Math.round(nrm(P(el, 'x')) * 100) + ' · ' + Math.round(nrm(P(el, 'y')) * 100); const s = el.querySelector('.gxy-s'); s.style.setProperty('--x', nrm(P(el, 'x')).toFixed(4)); s.style.setProperty('--y', (1 - nrm(P(el, 'y'))).toFixed(4)); }
    else if (t === 'vf' || t === 'hs') { gt.textContent = fmtTxt(el); el.querySelector('.gtr').style.setProperty('--p', nrm(p).toFixed(4)); }
    else { draw(el); if (gt) gt.textContent = t === 'bd' ? onText(el) : fmtTxt(el); }
  };
  // положение пальца → доля по поверхности регулятора
  const frac = (el, e) => {
    const t = el.dataset.gx, r = surf(el).getBoundingClientRect();
    if (t === 'xy') return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (t === 'vf') return [1 - clamp((e.clientY - r.top - 11) / (r.height - 22), 0, 1)];
    if (t === 'hs') return [clamp((e.clientX - r.left - 11) / (r.width - 22), 0, 1)];
    if (t === 'mx') return [1 - clamp(x, 0, 1)];
    if (t === 'fc') return [clamp((x * 342 - 30) / 270, 0, 1)];
    if (t === 'sw') return [clamp((Math.abs(x * 342 - 171) - 14) / 130, 0, 1)];
    if (t === 'bd') return [x * 342];
    return [0];
  };
  const apply = (el, e) => {
    const t = el.dataset.gx, f = frac(el, e);
    if (t === 'xy') { setP(P(el, 'x'), f[0]); setP(P(el, 'y'), 1 - f[1]); }
    else if (t === 'bd') {
      const k = d.h; if (!k) return;
      if (!d.moved || (k === 'lo' && el.dataset.lon !== '1') || (k === 'hi' && el.dataset.hon !== '1')) return;
      setP(P(el, k), k === 'lo' ? clamp((f[0] - 10) / 130, 0, 1) : clamp((f[0] - 200) / 132, 0, 1));
    } else setP(P(el, 'v'), f[0]);
    refresh(el);
  };
  const reset = (el) => {
    const t = el.dataset.gx;
    for (const r of t === 'xy' ? ['x', 'y'] : t === 'bd' ? ['lo', 'hi'] : ['v']) { const p = P(el, r); if (p) { const min = +p.dataset.kmin, max = +p.dataset.kmax; setP(p, (+p.dataset.kdef - min) / ((max - min) || 1)); } }
    refresh(el);
    for (const p of el.querySelectorAll('.gp')) p.dispatchEvent(new Event('change', { bubbles: true }));
  };
  root.addEventListener('pointerdown', (e) => {
    const el = find(e); if (!el || (e.button != null && e.button > 0)) return;
    const now = Date.now();
    if (last && last.el === el && now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 14 && el.dataset.gx !== 'bd') { last = null; d = null; reset(el); e.preventDefault(); return; }
    last = { el, t: now, x: e.clientX, y: e.clientY };
    d = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, h: null };
    try { el.setPointerCapture(e.pointerId); } catch { /* */ }
    el.classList.add('drag');
    if (el.dataset.gx === 'bd') { const x = frac(el, e)[0], a = 10 + nrm(P(el, 'lo')) * 130, b = 200 + nrm(P(el, 'hi')) * 132; d.h = Math.abs(x - a) <= Math.abs(x - b) ? 'lo' : 'hi'; }
    else apply(el, e);
    e.preventDefault();
  });
  root.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) > 5) d.moved = true;
    apply(d.el, e);
  });
  const end = (e) => {
    if (!d || (e && e.pointerId !== d.id)) return;
    const el = d.el, dd = d; d = null;
    el.classList.remove('drag');
    if (el.dataset.gx === 'bd' && !dd.moved && dd.h) { // касание края — включить/выключить срез
      const key = dd.h === 'lo' ? 'lon' : 'hon', sw = el.querySelector('.gs[data-r="' + (dd.h === 'lo' ? 'slo' : 'shi') + '"]');
      sw.checked = el.dataset[key] !== '1'; el.dataset[key] = sw.checked ? '1' : '0'; refresh(el);
      sw.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    for (const p of el.querySelectorAll('.gp')) p.dispatchEvent(new Event('change', { bubbles: true }));
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('keydown', (e) => {
    const el = find(e); if (!el || !/^Arrow(Up|Right|Down|Left)$/.test(e.key) || el.dataset.gx === 'xy' || el.dataset.gx === 'bd') return;
    const p = P(el, 'v'), st = (+p.dataset.kstep || 0.01) * (e.shiftKey ? 5 : 1), dir = /Up|Right/.test(e.key) ? 1 : -1;
    const min = +p.dataset.kmin, max = +p.dataset.kmax; setP(p, (+p.dataset.kv + dir * st - min) / ((max - min) || 1)); refresh(el); p.dispatchEvent(new Event('change', { bubbles: true }));
    e.preventDefault();
  });
}
