// Графические регуляторы (слово автора 13.12.2026: «графика вместо крутилок»). Для вызывающих — как крутилка (ui/knob.js): внутри
// скрытые узлы-«посредники» с data-атрибутом вызывающего (data-dk…), свойством `value` и событиями input (на ходу) и change (отпустили),
// поэтому прежние обработчики работают без правок, звук не затронут. Касание и жесты: тяните; двойное касание — значение по умолчанию;
// стрелки — шаг. Виды: xy (две настройки одним касанием), vf (вертикальный движок), hs (ползунок), fc (кривая нарастания),
// sw (стерео-ширина), bd (полоса срезов низа/верха), mx (граница-баланс двух голосов), env (кривая «удар — спад — хвост» с тремя точками),
// eq (линия тона с тремя точками, ±12 dB).
import './gfx.css';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lang = () => (document.documentElement.lang || 'ru').slice(0, 2);
const num = (v, dec) => { const s = (+v).toFixed(dec); return lang() === 'en' ? s : s.replace('.', ','); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Посредник: невидимый узел со значением; p = { attr, k, v, min, max, step, def, role }
const proxy = (p) => '<i hidden class="gp" ' + (p.attr || 'data-dk') + '="' + p.k + '" data-r="' + (p.role || 'v') + '" data-kmin="' + p.min + '" data-kmax="' + p.max +
  '" data-kstep="' + (p.step || 0.01) + '" data-kdef="' + (p.def != null ? p.def : p.v) + '" data-kv="' + p.v + '"' + (p.pw && p.pw !== 1 ? ' data-kpw="' + p.pw + '"' : '') + '></i>';
const val = (el, r = 'v') => { const p = el.querySelector('.gp[data-r="' + r + '"]'); return p ? +p.dataset.kv : 0; };
// Доля 0…1 по значению; pw > 1 — «сжатая» шкала (мелкие значения растянуты: время атаки от 1 мс до 1,5 с)
const toN = (v, min, max, pw = 1) => { const f = clamp((v - min) / ((max - min) || 1), 0, 1); return pw === 1 ? f : Math.pow(f, 1 / pw); };
const nrm = (p) => toN(+p.dataset.kv, +p.dataset.kmin, +p.dataset.kmax, +p.dataset.kpw || 1);
const defN = (p) => toN(+p.dataset.kdef, +p.dataset.kmin, +p.dataset.kmax, +p.dataset.kpw || 1);
const setP = (p, n, ev = 'input') => { // n — доля 0…1
  const min = +p.dataset.kmin, max = +p.dataset.kmax, st = +p.dataset.kstep || 0.01, w = +p.dataset.kpw || 1;
  const v = +clamp(Math.round((min + (w === 1 ? clamp(n, 0, 1) : Math.pow(clamp(n, 0, 1), w)) * (max - min)) / st) * st, min, max).toFixed(6);
  if (+p.dataset.kv === v && ev !== 'change') return false;
  p.dataset.kv = v; p.value = v; p.dispatchEvent(new Event(ev, { bubbles: true }));
  return true;
};
const P = (el, r) => el.querySelector('.gp[data-r="' + r + '"]');
// Подпись значения. fmt: 'pct' — доля шкалы; 'v100' — значение × 100 %; 'ms' — миллисекунды (от секунды — секунды, unit «мс|с»);
// 'db' — со знаком, шаг 0,5; иначе — число (dec знаков) и unit
const fmtv = (v, min, max, o = {}) => {
  const f = o.fmt || 'pct';
  if (f === 'pct') return Math.round(((v - min) / ((max - min) || 1)) * 100) + '%';
  if (f === 'v100') return Math.round(v * 100) + '%';
  if (f === 'ms') { const [m, s] = (o.unit || 'ms|s').split('|'); return v >= 1000 ? num(v / 1000, 1) + ' ' + s : Math.round(v) + ' ' + m; }
  if (f === 'db') { const h = Math.round(v * 2) / 2; return (h > 0 ? '+' : '') + num(h, h % 1 ? 1 : 0) + ' dB'; }
  return num(v, o.dec || 0) + (o.unit || '');
};
const text = (p, o) => fmtv(+p.dataset.kv, +p.dataset.kmin, +p.dataset.kmax, o);

/* ---------- разметка ---------- */
const shell = (type, cls, label, inner, extra = '') => '<div class="gx ' + cls + '" data-gx="' + type + '" role="group" tabindex="0" aria-label="' + esc(label) + '"' + extra + '>' + inner + '</div>';

// xy: p1 — по горизонтали (слева меньше), p2 — по вертикали (сверху больше; у звука без второй настройки p2 нет — точка ходит по линии). lbl: [лево, право, верх, низ]
export function xyHTML({ p1, p2, label, lbl, text }) {
  const ny = p2 ? 1 - (p2.v - p2.min) / (p2.max - p2.min) : 0.5;
  return shell('xy', 'gxy' + (p2 ? '' : ' one'), label, proxy({ ...p1, role: 'x' }) + (p2 ? proxy({ ...p2, role: 'y' }) : '') +
    '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(text || '') + '</b></div>' +
    '<div class="gxy-s" style="--x:' + ((p1.v - p1.min) / (p1.max - p1.min)).toFixed(4) + ';--y:' + ny.toFixed(4) + '">' +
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
  return shell('hs', 'ghs' + (o.cls ? ' ' + o.cls : ''), label, proxy(p) + '<div class="ghl"><span>' + esc(label) + '</span><b class="gt">' + esc(text0(p, o)) + '</b></div><div class="gtr" style="--p:' + n.toFixed(4) + '"><i class="rail"></i><i class="fill"></i><i class="gh"></i></div>',
    ' data-fmt="' + (o.fmt || 'pct') + '" data-dec="' + (o.dec || 0) + '" data-unit="' + esc(o.unit || '') + '"');
}
const text0 = (p, o) => fmtv(+p.v, +p.min, +p.max, o);

// Кривая «удар — спад — хвост» (env) и линия тона (eq) рисуются в общем поле VW × VH; касание переводится в него (с учётом полей вокруг рисунка)
const VW = 358, VH = 86, ENV_Y1 = 14, ENV_Y3 = 60, EQ_X = [60, 179, 298], EQ_Y = (n) => 43 - (n * 24 - 12) * 2.7;
const envGeom = (S) => {
  const n1 = S.p1 == null ? 0.5 : S.p1, x2 = 96 + (S.p2 == null ? 0.35 : S.p2) * 120;
  return { x1: 10 + (S.inv ? 1 - n1 : n1) * 50, x2, y2: S.y2 == null ? 34 : 22 + (1 - S.y2) * 34, x3: Math.min(346, x2 + 36 + (S.p3 == null ? 0.4 : S.p3) * 100) };
};
// Кривая нарастания (fc), стерео-ширина (sw), полоса срезов (bd), баланс двух голосов (mx) — рисуются SVG/HTML заново при движении
const INNER = {
  fc: (S) => { const x = 30 + S.n * 270, c = 6 + (x - 6) * 0.5, d = 'M6 76 C' + c.toFixed(1) + ' 76 ' + c.toFixed(1) + ' 14 ' + x.toFixed(1) + ' 14 L336 14';
    return '<svg viewBox="0 0 342 88" aria-hidden="true"><path d="' + d + ' L336 76 L6 76Z" class="ar"/><path d="' + d + '" class="ln"/><circle cx="' + x.toFixed(1) + '" cy="14" r="11" class="hd"/><text x="8" y="84" class="tx">' + esc(S.l[0]) + '</text><text x="334" y="84" class="tx" text-anchor="end">' + esc(S.l[1]) + '</text></svg>'; },
  sw: (S) => { const w = 14 + S.n * 130, a = 171 - w, b = 171 + w;
    return '<svg viewBox="0 0 342 72" aria-hidden="true"><line x1="171" y1="8" x2="171" y2="64" class="gl2"/><line x1="' + a.toFixed(1) + '" y1="36" x2="' + b.toFixed(1) + '" y2="36" class="ln soft"/><circle cx="' + a.toFixed(1) + '" cy="36" r="15" class="hd"/><circle cx="' + b.toFixed(1) +
      '" cy="36" r="15" class="hd"/><text x="' + a.toFixed(1) + '" y="41" class="tl" text-anchor="middle">' + esc(S.l[0]) + '</text><text x="' + b.toFixed(1) + '" y="41" class="tl" text-anchor="middle">' + esc(S.l[1]) + '</text></svg>'; },
  bd: (S) => { const a = 10 + S.lo * 130, b = 200 + S.hi * 132, pts = ['M6 84'].concat(S.lon ? ['L' + (a - 12).toFixed(1) + ' 84', 'L' + a.toFixed(1) + ' 26'] : ['L6 26'], S.hon ? ['L' + b.toFixed(1) + ' 26', 'L' + (b + 12).toFixed(1) + ' 84'] : ['L336 26', 'L336 84'], ['Z']).join(' ');
    return '<svg viewBox="0 0 342 96" aria-hidden="true"><path d="' + pts + '" class="ar ln"/><circle cx="' + a.toFixed(1) + '" cy="26" r="11" class="hd' + (S.lon ? '' : ' off') + '"/><circle cx="' + b.toFixed(1) + '" cy="26" r="11" class="hd' + (S.hon ? '' : ' off') + '"/><text x="8" y="92" class="tx">' + esc(S.l[0]) + '</text><text x="334" y="92" class="tx" text-anchor="end">' + esc(S.l[1]) + '</text></svg>'; },
  env: (S) => { const g = envGeom(S), f = (n) => n.toFixed(1), L = S.l;
    const d = 'M6 ' + ENV_Y3 + ' L' + f(g.x1) + ' ' + ENV_Y1 + ' C' + f(g.x1 + (g.x2 - g.x1) * 0.35) + ' ' + ENV_Y1 + ' ' + f(g.x1 + (g.x2 - g.x1) * 0.65) + ' ' + f(g.y2) + ' ' + f(g.x2) + ' ' + f(g.y2) +
      ' C' + f(g.x2 + (g.x3 - g.x2) * 0.3) + ' ' + f(g.y2) + ' ' + f(g.x2 + (g.x3 - g.x2) * 0.55) + ' ' + ENV_Y3 + ' ' + f(g.x3) + ' ' + ENV_Y3;
    const dot = (x, y, on, act) => '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="10" class="hd' + (on ? '' : ' off') + (act ? ' act' : '') + '"/>';
    const cap = (x, t) => '<text x="' + f(clamp(x, 22, 334)) + '" y="83" class="tx" text-anchor="middle">' + esc(t) + '</text>';
    return '<svg viewBox="0 0 ' + VW + ' ' + VH + '" aria-hidden="true"><path d="' + d + ' L' + f(g.x3) + ' ' + ENV_Y3 + ' L6 ' + ENV_Y3 + 'Z" class="ar"/><path d="' + d + '" class="ln"/>' +
      dot(g.x1, ENV_Y1, S.p1 != null, S.act === 'p1') + dot(g.x2, g.y2, S.p2 != null, S.act === 'p2') + dot(g.x3, ENV_Y3, S.p3 != null, S.act === 'p3') + cap(g.x1, L[0]) + cap(g.x2, L[1]) + cap(g.x3, L[2]) + '</svg>'; },
  eq: (S) => { const f = (n) => n.toFixed(1), ys = S.v.map((n) => EQ_Y(n)), L = S.l;
    const d = 'M6 ' + f(ys[0]) + ' L60 ' + f(ys[0]) + ' C110 ' + f(ys[0]) + ' 122 ' + f(ys[1]) + ' 179 ' + f(ys[1]) + ' C236 ' + f(ys[1]) + ' 248 ' + f(ys[2]) + ' 298 ' + f(ys[2]) + ' L352 ' + f(ys[2]);
    const sgn = (n) => { const h = Math.round(((n * 24) - 12) * 2) / 2; return (h > 0 ? '+' : '') + num(h, h % 1 ? 1 : 0); };
    return '<svg viewBox="0 0 ' + VW + ' ' + VH + '" aria-hidden="true"><line x1="0" y1="43" x2="' + VW + '" y2="43" class="zl"/><path d="' + d + ' L352 43 L6 43Z" class="ar"/><path d="' + d + '" class="ln"/>' +
      EQ_X.map((x, i) => '<circle cx="' + x + '" cy="' + f(ys[i]) + '" r="11" class="hd' + (S.act === i ? ' act' : '') + '"/><text x="' + x + '" y="' + f(ys[i] > 58 ? ys[i] - 16 : ys[i] + 26) + '" class="dl" text-anchor="middle">' + esc(L[i]) + ' ' + sgn(S.v[i]) + '</text>').join('') + '</svg>'; },
  mx: (S) => { const m = Math.round(S.n * 100);
    return '<div class="a" style="width:' + (100 - m) + '%">' + esc(S.l[0]) + '</div><div class="b" style="width:' + m + '%">' + esc(S.l[1]) + '</div><i style="left:calc(' + (100 - m) + '% - 3px)"></i>'; }
};
const stateOf = (el) => {
  const t = el.dataset.gx, l = (el.dataset.lbl || '').split('|');
  if (t === 'bd') return { lo: nrm(P(el, 'lo')), hi: nrm(P(el, 'hi')), lon: el.dataset.lon === '1', hon: el.dataset.hon === '1', l };
  if (t === 'env') { const g = (r) => (P(el, r) ? nrm(P(el, r)) : null); return { p1: g('p1'), p2: g('p2'), y2: g('y2'), p3: g('p3'), inv: el.dataset.inv === '1', act: el.dataset.act || '', l }; }
  if (t === 'eq') return { v: ['lo', 'mid', 'hi'].map((r) => nrm(P(el, r))), act: el.dataset.act ? ['lo', 'mid', 'hi'].indexOf(el.dataset.act) : -1, l };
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

// env: p — { p1: «удар» (inv: true — больше значит ближе к началу), p2: «спад», y2: уровень после спада (не обязателен), p3: «хвост» }; любая точка может быть null.
// l: подписи точек; hint — подпись, пока ничего не тянут
export function envHTML(p, label, l, hint = '') {
  const px = (r) => (p[r] ? proxy({ ...p[r], role: r }) : '');
  return shell('env', 'gcv genv', label, px('p1') + px('p2') + px('y2') + px('p3') + '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(hint) + '</b></div><div class="gi">' +
    INNER.env({ p1: p.p1 ? toN(p.p1.v, p.p1.min, p.p1.max, p.p1.pw) : null, p2: p.p2 ? toN(p.p2.v, p.p2.min, p.p2.max, p.p2.pw) : null, y2: p.y2 ? toN(p.y2.v, p.y2.min, p.y2.max, p.y2.pw) : null,
      p3: p.p3 ? toN(p.p3.v, p.p3.min, p.p3.max, p.p3.pw) : null, inv: !!(p.p1 && p.p1.inv), act: '', l }) + '</div>', ' data-lbl="' + esc(l.join('|')) + '" data-hint="' + esc(hint) + '" data-inv="' + (p.p1 && p.p1.inv ? 1 : 0) + '"');
}
// eq: p — { lo, mid, hi } (−12…+12 dB, шаг 0,5); l — имена точек
export function eqHTML(p, label, l, hint = '') {
  const v = (r) => toN(p[r].v, p[r].min, p[r].max);
  return shell('eq', 'gcv geq', label, ['lo', 'mid', 'hi'].map((r) => proxy({ ...p[r], role: r })).join('') + '<div class="gxy-h"><span>' + esc(label) + '</span><b class="gt">' + esc(hint) + '</b></div><div class="gi">' +
    INNER.eq({ v: [v('lo'), v('mid'), v('hi')], act: -1, l }) + '</div>', ' data-lbl="' + esc(l.join('|')) + '" data-hint="' + esc(hint) + '"');
}

/* ---------- касания ---------- */
const bound = new WeakSet();
export function bindGfx(root, { onText = () => '' } = {}) { // onText(el, роль) — подпись полосы срезов («70 Гц · выкл»); у env и eq — подпись тянутой точки (роль '' — ничего не тянут)
  if (bound.has(root)) return;
  bound.add(root);
  let d = null, last = null;
  const find = (e) => e.target.closest && e.target.closest('.gx');
  const surf = (el) => el.querySelector('.gxy-s') || el.querySelector('.gtr') || el.querySelector('.gi');
  const fmtTxt = (el, r = 'v') => { const p = P(el, r), o = { fmt: el.dataset.fmt, dec: +el.dataset.dec, unit: el.dataset.unit }; return text(p, o); };
  const refresh = (el) => { // подпись значения у только что двинутого регулятора
    const t = el.dataset.gx, gt = el.querySelector('.gt'), p = el.querySelector('.gp');
    if (t === 'xy') { const py = P(el, 'y'); gt.textContent = Math.round(nrm(P(el, 'x')) * 100) + (py ? ' · ' + Math.round(nrm(py) * 100) : ''); const s = el.querySelector('.gxy-s'); s.style.setProperty('--x', nrm(P(el, 'x')).toFixed(4)); s.style.setProperty('--y', py ? (1 - nrm(py)).toFixed(4) : '0.5'); }
    else if (t === 'vf' || t === 'hs') { gt.textContent = fmtTxt(el); el.querySelector('.gtr').style.setProperty('--p', nrm(p).toFixed(4)); }
    else { draw(el); if (gt) gt.textContent = t === 'bd' ? onText(el) : t === 'env' || t === 'eq' ? onText(el, el.dataset.act || '') || el.dataset.hint || '' : fmtTxt(el); }
  };
  // касание → точка в поле рисунка VW × VH (рисунок вписан по центру, вокруг могут быть поля)
  const vb = (el, e) => {
    const r = el.querySelector('svg').getBoundingClientRect(), k = Math.min(r.width / VW, r.height / VH) || 1;
    return [(e.clientX - r.left - (r.width - VW * k) / 2) / k, (e.clientY - r.top - (r.height - VH * k) / 2) / k];
  };
  // положение пальца → доля по поверхности регулятора
  const frac = (el, e) => {
    const t = el.dataset.gx, r = surf(el).getBoundingClientRect();
    if (t === 'xy') return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    if (t === 'env' || t === 'eq') return vb(el, e);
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
    if (t === 'xy') { setP(P(el, 'x'), f[0]); if (P(el, 'y')) setP(P(el, 'y'), 1 - f[1]); }
    else if (t === 'env') {
      const k = d.h, S = stateOf(el), g = envGeom(S);
      if (!k) return;
      el.dataset.act = k;
      if (k === 'p1') { const n = clamp((f[0] - 10) / 50, 0, 1); setP(P(el, 'p1'), S.inv ? 1 - n : n); }
      else if (k === 'p2') { setP(P(el, 'p2'), (f[0] - 96) / 120); if (P(el, 'y2')) setP(P(el, 'y2'), 1 - (f[1] - 22) / 34); }
      else setP(P(el, 'p3'), (f[0] - (g.x2 + 36)) / 100);
    } else if (t === 'eq') {
      const k = d.h;
      if (!k) return;
      el.dataset.act = k;
      setP(P(el, k), (clamp((43 - f[1]) / 2.7, -12, 12) + 12) / 24);
    }
    else if (t === 'bd') {
      const k = d.h; if (!k) return;
      if (!d.moved || (k === 'lo' && el.dataset.lon !== '1') || (k === 'hi' && el.dataset.hon !== '1')) return;
      setP(P(el, k), k === 'lo' ? clamp((f[0] - 10) / 130, 0, 1) : clamp((f[0] - 200) / 132, 0, 1));
    } else setP(P(el, 'v'), f[0]);
    refresh(el);
  };
  const reset = (el) => {
    for (const p of el.querySelectorAll('.gp')) setP(p, defN(p));
    delete el.dataset.act;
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
    else if (el.dataset.gx === 'env' || el.dataset.gx === 'eq') { // ближайшая точка; тянется сразу, без порога
      const [x, y] = frac(el, e), S = stateOf(el);
      let c;
      if (el.dataset.gx === 'eq') c = ['lo', 'mid', 'hi'].map((r, i) => [r, Math.abs(x - EQ_X[i])]);
      else { const g = envGeom(S); c = [['p1', Math.hypot(x - g.x1, y - ENV_Y1)], ['p2', Math.hypot(x - g.x2, y - g.y2)], ['p3', Math.hypot(x - g.x3, y - ENV_Y3)]].filter(([r]) => S[r] != null); }
      c.sort((a, b) => a[1] - b[1]);
      d.h = c.length ? c[0][0] : null;
      apply(el, e);
    }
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
    if (el.dataset.act) { delete el.dataset.act; refresh(el); } // отпустили — снова подсказка
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('keydown', (e) => {
    const el = find(e); if (!el || !/^Arrow(Up|Right|Down|Left)$/.test(e.key) || ['xy', 'bd', 'env', 'eq'].includes(el.dataset.gx)) return;
    const p = P(el, 'v'), st = (+p.dataset.kstep || 0.01) * (e.shiftKey ? 5 : 1), dir = /Up|Right/.test(e.key) ? 1 : -1;
    const min = +p.dataset.kmin, max = +p.dataset.kmax; setP(p, (+p.dataset.kv + dir * st - min) / ((max - min) || 1)); refresh(el); p.dispatchEvent(new Event('change', { bubbles: true }));
    e.preventDefault();
  });
}
