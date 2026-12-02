// «Запечённая кромка» стекла (Стекло 6, docs/glass/00-concept.md): чистый расчёт КОЛЬЦА — полосы фаски шириной B у края скруглённого
// прямоугольника. Внутри — прозрачно (alpha 0), по кромке обои «сгибаются»: пиксель кольца берёт цвет обоев не со своего места, а со
// смещением по нормали к краю A·(1−t)^γ (t = расстояние от края / B), плюс блик (Френель) со стороны света и тёмная кромка с обратной,
// плюс тонкая линия 1 px по самому краю. К внутреннему краю кольца смещение и alpha → 0 с нулевым наклоном, шва нет.
// Без DOM: работает в рабочем потоке (ringworker.js) и срезами на главном; проверяется tests/ringmath.test.js.
export const RING_VER = 3; // 3: кромка уже (5–8 px), положение — точное (кольца только у неподвижных элементов)
// Положение кольца по обоям квантуется шагом QPOS (px): кольцо у плиток, стоящих выше/ниже на ≤ QPOS/2, одно и то же (отражение обоев у кромки
// сдвигается на те же ≤ 8 px — на размытых обоях не видно), поэтому набор колец на экране конечен и кэшируется (Стекло 7, docs/glass/00-concept.md).
export const STRENGTHS = { soft: { b: 0.75, a: 0.55, hi: 0.7 }, normal: { b: 1, a: 1, hi: 1 }, strong: { b: 1.25, a: 1.5, hi: 1.2 } };
export const GAMMA = 2.2, ALPHA_MAX = 0.92;

// ширина фаски (CSS px) по меньшей стороне и силе: 7…13 px у «обычного»
export function bevelFor(w, h, strength = 'normal') {
  const s = STRENGTHS[strength] || STRENGTHS.normal;
  return Math.max(5, Math.min(8, Math.min(w, h) * 0.12 * s.b + 2));
}
// амплитуда сгиба (CSS px)
export const foldFor = (B, strength = 'normal') => B * 0.9 * (STRENGTHS[strength] || STRENGTHS.normal).a;
// расстояние внутрь от края скруглённого прямоугольника (>0 внутри) и внешняя нормаль (nx, ny)
export function sdf(x, y, w, h, r, out) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const cx = Math.min(Math.max(x, r), w - r), cy = Math.min(Math.max(y, r), h - r), dx = x - cx, dy = y - cy;
  if (dx === 0 && dy === 0) { // середина: ближайшая сторона
    const l = x, rr = w - x, t = y, b = h - y, m = Math.min(l, rr, t, b);
    out.d = m; out.nx = m === l ? -1 : m === rr ? 1 : 0; out.ny = m === l || m === rr ? 0 : m === t ? -1 : 1; return;
  }
  const len = Math.hypot(dx, dy); out.d = r - len; out.nx = dx / len; out.ny = dy / len;
}
const smooth = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };

// Цвет обоев (билинейно) в точке (px, py) в координатах слоя обоев, масштаб wall.S → out[0..2]
function sampleWall(wall, px, py, out) {
  const W = wall.w, H = wall.h, d = wall.data;
  let fx = px * wall.S - 0.5, fy = py * wall.S - 0.5;
  fx = fx < 0 ? 0 : fx > W - 1 ? W - 1 : fx; fy = fy < 0 ? 0 : fy > H - 1 ? H - 1 : fy;
  const x0 = fx | 0, y0 = fy | 0, x1 = x0 + 1 < W ? x0 + 1 : x0, y1 = y0 + 1 < H ? y0 + 1 : y0, ax = fx - x0, ay = fy - y0;
  const i00 = (y0 * W + x0) * 4, i10 = (y0 * W + x1) * 4, i01 = (y1 * W + x0) * 4, i11 = (y1 * W + x1) * 4;
  for (let c = 0; c < 3; c++) out[c] = (d[i00 + c] * (1 - ax) + d[i10 + c] * ax) * (1 - ay) + (d[i01 + c] * (1 - ax) + d[i11 + c] * ax) * ay;
}

// p = {w, h, r, x, y, S, B, A, lift, dark, hi}; wall = {data, w, h, S, pad}: RGBA слоя обоев; pad — отступ слоя за окном (24 px).
// x, y — положение элемента в окне (CSS px). Возвращает {data: Uint8ClampedArray RGBA, pw, ph, n: число пикселей кольца}.
export function bakeRing(wall, p, rowFrom = 0, rowTo = Infinity, into = null) {
  const S = p.S, pw = Math.ceil(p.w * S), ph = Math.ceil(p.h * S);
  const data = into || new Uint8ClampedArray(pw * ph * 4), o = { d: 0, nx: 0, ny: 0 }, c = [0, 0, 0];
  const B = p.B, A = p.A, hiK = 0.55 * (p.hi || 1), loK = 0.3, lift = p.lift || 0, liftC = p.dark ? 0 : 255;
  const LX = -0.62, LY = -0.78; // свет сверху-слева
  const band = Math.ceil(B * S) + 1, y1 = Math.min(ph, rowTo);
  let n = 0;
  for (let j = Math.max(0, rowFrom); j < y1; j++) {
    const rowEdge = j < band || j >= ph - band; // у верхней/нижней стороны — вся строка, иначе только края
    const xs = rowEdge ? 0 : pw - band, xe = pw;
    for (let i = 0; i < xe; i++) {
      if (!rowEdge && i >= band && i < xs) { i = xs - 1; continue; }
      const lx = (i + 0.5) / S, ly = (j + 0.5) / S;
      sdf(lx, ly, p.w, p.h, p.r, o);
      const t = o.d / B;
      if (t >= 1 || o.d < -0.5) continue;
      const u = 1 - (t < 0 ? 0 : t), off = A * Math.pow(u, GAMMA);
      // сгиб: берём обои глубже внутри (линза-«выпуклая» кромка растягивает внутренность к краю)
      sampleWall(wall, p.x + lx - o.nx * off + wall.pad, p.y + ly - o.ny * off + wall.pad, c);
      if (lift) { c[0] += (liftC - c[0]) * lift; c[1] += (liftC - c[1]) * lift; c[2] += (liftC - c[2]) * lift; }
      const s = o.nx * LX + o.ny * LY, rim = Math.pow(u, 2.4);
      const lit = s > 0 ? s * rim * hiK : 0, shade = s < 0 ? -s * rim * loK : 0;
      if (lit) { c[0] += (255 - c[0]) * lit; c[1] += (255 - c[1]) * lit; c[2] += (255 - c[2]) * lit; }
      if (shade) { const k = 1 - shade; c[0] *= k; c[1] *= k; c[2] *= k; }
      // линия 1 px по самому краю: светлая у освещённой стороны, тёмная у теневой, тонкий контур вокруг
      let a = ALPHA_MAX * smooth(u);
      if (o.d < 1) {
        const ln = 1 - (o.d < 0 ? 0 : o.d), k2 = ln * (s > 0 ? 0.8 * s : 0.55 * -s);
        if (s > 0) { c[0] += (255 - c[0]) * k2; c[1] += (255 - c[1]) * k2; c[2] += (255 - c[2]) * k2; } else { const k = 1 - k2; c[0] *= k; c[1] *= k; c[2] *= k; }
        const ring = ln * 0.16; c[0] *= 1 - ring; c[1] *= 1 - ring; c[2] *= 1 - ring;
        a = Math.max(a, 0.5 + 0.4 * ln);
      }
      const q = (j * pw + i) * 4;
      data[q] = c[0]; data[q + 1] = c[1]; data[q + 2] = c[2]; data[q + 3] = a * 255; n++;
    }
  }
  return { data, pw, ph, n };
}
// Ключ кольца: размер, радиус (целые px), положение по обоям (квантовано QPOS), версия обоев, сила, режим, масштаб
export const dimKey = (w, h, r, strength, mode, S = 2) => Math.round(w) + 'x' + Math.round(h) + 'r' + Math.round(r) + '|' + strength + '|' + mode + '|' + S;
export const ringKey = (w, h, r, x, y, wallVer, strength, mode, S = 2) => 'r' + RING_VER + ':' + dimKey(w, h, r, strength, mode, S) + '@' + Math.round(x) + ',' + Math.round(y) + '|' + wallVer;
