// Анализ обоев «Жидкого стекла» (слово автора 02.12.2026): при выборе картинки считаем, что на ней — светлое или тёмное, какие цвета,
// насколько она пёстрая, — и предлагаем затемнение, размытие, плотность заливки панелей и усиление текста, чтобы сразу было «плюс-минус норма».
// Чистые функции без DOM: на вход — RGBA-данные уменьшенной копии (AN_W×AN_H, как на портретном экране), на выход — объект `analysis`.
// Контраст — по WCAG (относительная яркость из линейного sRGB). Хранится вместе с обоями (core/wallpaper.js).
export const AN_W = 64, AN_H = 112, AN_VER = 1;
export const CONTRAST_MIN = 4.5;                 // WCAG AA для основного текста
export const DIM_MAX_REC = 60, BLUR_MAX_REC = 24;
export const DIM_FLOOR = 6;                      // совсем без затемнения стекло на обоях не оставляем
export const DIM_EXTRA = 0.2;                    // постоянная добавка стилей в режиме «Прозрачное» (--gl-dim-x, glass.css); в «Матовом» — 0
export const INK_Y = { light: 0.008, dark: 1 };  // относительная яркость основного текста темы (--ink): почти чёрный / белый
export const ZONES = { top: 0.25, bot: 0.85 };   // доли высоты: шапка / середина / нижние вкладки

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
export const relLum = (r, g, b) => 0.2126 * LIN[r | 0] + 0.7152 * LIN[g | 0] + 0.0722 * LIN[b | 0];
export const encode = (y) => (y <= 0.0031308 ? 12.92 * y : 1.055 * Math.max(0, y) ** (1 / 2.4) - 0.055);   // линейная яркость → sRGB 0..1
export const decode = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const contrast = (y1, y2) => (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export const lumKindOf = (lum) => (lum < 0.5 ? 'dark' : 'light');

// процентиль отсортированного массива (0..1)
export function pct(sorted, p) {
  const n = sorted.length; if (!n) return 0.5;
  return sorted[Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))))];
}

// Медианное сечение: до k цветов, доли по числу пикселей; близкие цвета (расстояние < 14) сливаются
export function dominantColors(data, k = 4) {
  const n = data.length >> 2; if (!n) return [];
  const step = Math.max(1, Math.floor(n / 4096)), px = [];
  for (let i = 0; i < n; i += step) { const a = data[i * 4 + 3] / 255; px.push([data[i * 4] * a + 128 * (1 - a), data[i * 4 + 1] * a + 128 * (1 - a), data[i * 4 + 2] * a + 128 * (1 - a)]); }
  const boxes = [px];
  while (boxes.length < k) {
    let bi = -1, bs = 0, bc = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } const s = (hi - lo) * Math.sqrt(b.length); if (s > bs) { bs = s; bi = i; bc = c; } }
    });
    if (bi < 0 || bs < 1) break;
    const b = boxes[bi].sort((x, y) => x[bc] - y[bc]), m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  let cols = boxes.filter((b) => b.length).map((b) => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return { rgb: s.map((v) => v / b.length), w: b.length }; });
  const out = [];
  for (const c of cols.sort((a, b) => b.w - a.w)) {
    const t = out.find((o) => Math.hypot(o.rgb[0] - c.rgb[0], o.rgb[1] - c.rgb[1], o.rgb[2] - c.rgb[2]) < 14);
    if (t) { t.rgb = t.rgb.map((v, i) => (v * t.w + c.rgb[i] * c.w) / (t.w + c.w)); t.w += c.w; } else out.push({ rgb: c.rgb.slice(), w: c.w });
  }
  const tot = out.reduce((a, o) => a + o.w, 0) || 1;
  return out.sort((a, b) => b.w - a.w).map((o) => ({ hex: hexOf(o.rgb), share: r2(o.w / tot) }));
}
export const hexOf = (rgb) => '#' + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export function hsvOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return { h, s: mx ? d / mx : 0, v: mx / 255 };
}
export function hexToRgb(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

// Плотность краёв: доля пикселей, где градиент Собеля (по яркости 0..1) выше порога
export function edgeDensity(luma, w, h, thr = 0.07) {
  if (w < 3 || h < 3) return 0;
  let cnt = 0, all = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -luma[i - w - 1] - 2 * luma[i - 1] - luma[i + w - 1] + luma[i - w + 1] + 2 * luma[i + 1] + luma[i + w + 1];
    const gy = -luma[i - w - 1] - 2 * luma[i - w] - luma[i - w + 1] + luma[i + w - 1] + 2 * luma[i + w] + luma[i + w + 1];
    if (Math.hypot(gx, gy) / 4 >= thr) cnt++; all++;
  }
  return all ? cnt / all : 0;
}

// Контраст основного текста темы с фоном «картинка + скрим» в худшей точке: для светлого текста худшая — самая светлая часть (p95),
// для тёмного — самая тёмная (p5). Скрим — цвет темы (белый на светлой, чёрный на тёмной), смешение в sRGB, как в canvas и CSS.
// dim — доля пользователя 0..1, extra — постоянная добавка стилей (DIM_EXTRA).
export function contrastAt(an, kind, dim, extra = DIM_EXTRA) {
  if (!an) return 21;
  const dark = kind === 'dark', y0 = dark ? an.p95 : an.p5, total = 1 - (1 - clamp(dim, 0, 1)) * (1 - clamp(extra, 0, 1));
  const mix = encode(y0) * (1 - total) + (dark ? 0 : 1) * total;
  return contrast(decode(mix), dark ? INK_Y.dark : INK_Y.light);
}

// Рекомендации: затемнение (процент, 0..60), размытие (px, 0..24), добавка заливки панелей (пункты, 0..8), усиление текста (флаг)
export function recommend(an, o = {}) {
  const kind = o.kind || (an && an.kind) || 'dark', extra = o.extra == null ? DIM_EXTRA : o.extra, busy = clamp((an && an.busy) || 0, 0, 1);
  let need = DIM_MAX_REC, reach = false;
  for (let d = 0; d <= DIM_MAX_REC; d++) if (contrastAt(an, kind, d / 100, extra) >= CONTRAST_MIN) { need = d; reach = true; break; }
  const dimRec = Math.round(clamp(Math.max(DIM_FLOOR, need + 3) + busy * 6, 0, DIM_MAX_REC));       // запас на заливку и детали + прибавка за пёстрость
  const blurRec = busy < 0.15 ? Math.round(busy / 0.15 * 3) : Math.round(clamp(3 + (busy - 0.15) / 0.85 * 13, 0, 16));
  const fillBoost = Math.round(busy * 8);
  const c = contrastAt(an, kind, dimRec / 100, extra);
  return { dimRec, blurRec: clamp(blurRec, 0, BLUR_MAX_REC), fillBoost, textBoost: !reach || c < 7 || busy >= 0.5, contrast: r2(c) };
}

// Главная функция: RGBA-данные w×h → analysis (хранится вместе с обоями)
export function analyzePixels(data, w = AN_W, h = AN_H) {
  const n = Math.min(w * h, data.length >> 2);
  if (!n) return null;
  const Y = new Float32Array(n), L = new Float32Array(n), zs = [0, 0, 0], zn = [0, 0, 0];
  let sumL = 0, sqL = 0, sumS = 0;
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3] / 255, r = data[i * 4] * a + 128 * (1 - a), g = data[i * 4 + 1] * a + 128 * (1 - a), b = data[i * 4 + 2] * a + 128 * (1 - a);
    Y[i] = relLum(r, g, b);
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; L[i] = l; sumL += l; sqL += l * l;
    const row = Math.floor(i / w) / h, z = row < ZONES.top ? 0 : row >= ZONES.bot ? 2 : 1; zs[z] += l; zn[z]++;
    sumS += hsvOf(r, g, b).s;
  }
  const lum = sumL / n, sd = Math.sqrt(Math.max(0, sqL / n - lum * lum));
  const sorted = Float32Array.from(Y).sort();
  const edges = edgeDensity(L, w, h), busy = clamp(0.55 * clamp(edges / 0.3, 0, 1) + 0.45 * clamp(sd / 0.3, 0, 1), 0, 1);
  const zone = (i) => (zn[i] ? zs[i] / zn[i] : lum), zones = { top: r3(zone(0)), mid: r3(zone(1)), bot: r3(zone(2)) };
  const spread = Math.max(zones.top, zones.mid, zones.bot) - Math.min(zones.top, zones.mid, zones.bot);
  const kind = lumKindOf(spread > 0.25 ? zones.mid : lum);   // зоны сильно расходятся — тема по середине (списки и карточки)
  const colors = dominantColors(data.subarray ? data.subarray(0, n * 4) : data, 4);
  let hx = 0, hy = 0;
  for (const c of colors) { const rgb = hexToRgb(c.hex), hv = hsvOf(rgb[0], rgb[1], rgb[2]), wt = c.share * hv.s; hx += Math.cos(hv.h * Math.PI / 180) * wt; hy += Math.sin(hv.h * Math.PI / 180) * wt; }
  const hue = Math.hypot(hx, hy) < 0.01 ? 0 : Math.round(((Math.atan2(hy, hx) * 180 / Math.PI) + 360) % 360);
  const an = { v: AN_VER, lum: r3(lum), sd: r3(sd), p5: r3(pct(sorted, 0.05)), p50: r3(pct(sorted, 0.5)), p95: r3(pct(sorted, 0.95)), zones, kind, colors, hue, sat: r2(sumS / n), edges: r3(edges), busy: r2(busy) };
  return { ...an, ...(() => { const r = recommend(an, { kind, extra: DIM_EXTRA }); return { dimRec: r.dimRec, blurRec: r.blurRec, fillBoost: r.fillBoost, textBoost: r.textBoost }; })() };
}
