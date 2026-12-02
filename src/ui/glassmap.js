// «Жидкое стекло» — расчёт карт преломления (чистые вычисления, без документа): общий для рабочего потока (glassworker.js)
// и запасного пути «порциями на главном потоке» (glassbuild.js). Карта смещения = сгиб кромки A·(1−t)^γ + линза ТЕЛА
// (смещение к центру 0.075·r по всему телу); карта света — линия 1.5 px, Френель (1−t)^2.6, внутренняя тень и молочность интерьера.
// Покрытие края сглажено, 8-битная карта смещения «раструшена» (без ступенек на больших радиусах). Описание — docs/glass/00-concept.md.
import { foldAt, fresnelAt } from './glassutil.js';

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

// p: w, h, radius, bezel — в CSS px; S — масштаб карты; peak — A в px (с учётом силы/матового); sp.gamma; body — k линзы тела; milk — молочность
// Возвращает задание: step(y0, y1) считает строки [y0, y1) — можно дробить на порции; disp/spec — RGBA-байты W×H; scale — для feDisplacementMap
export function createMapJob(p) {
  const { w, h, radius, bezel, peak, sp, frost, S, body: kb, milk } = p;
  const W = Math.round(w * S), H = Math.round(h * S), r = radius * S, bz = bezel * S, A = peak * S;
  const maxD = A + kb * Math.hypot(W / 2, H / 2) + 1e-6;
  const disp = new Uint8ClampedArray(W * H * 4), spec = new Uint8ClampedArray(W * H * 4);
  const lineK = frost ? 0 : 1, washK = frost ? 0.4 : 1, shadowEnd = bz * 1.3;
  function step(y0, y1) {
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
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
      disp[o] = 128 + vx / maxD * 127 + dz; disp[o + 1] = 128 + vy / maxD * 127 + dz; disp[o + 2] = 128; disp[o + 3] = 255; // Uint8ClampedArray сам ограничивает 0..255
      spec[o] = cr; spec[o + 1] = cg; spec[o + 2] = cb; spec[o + 3] = a;
    }
  }
  return { W, H, disp, spec, scale: 2 * maxD / S, step };
}
