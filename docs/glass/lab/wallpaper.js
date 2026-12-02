// Обои «как у Honor»: перламутровое небо сверху, внизу — бирюзово-персиковые глянцевые волны с бликами.
// Высотное поле (синусы с искривлением области) → нормаль → освещение и «отражение среды» по палитре. Один раз → wallpaper.jpg.
export function drawWallpaper(canvas, W = 1440, H = 2560) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hf = new Float32Array(W * H);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (u, v) => {
    // горизонтальные полосы к низу растягиваются (как в низу эталона)
    const sx = 1 + 1.8 * ss(0.6, 1, v);
    let a = u * 9.5 / sx, b = v * 15;
    for (let i = 0; i < 5; i++) { const na = a + 0.95 * Math.sin(b * 1.25 + i * 1.7 + 0.4), nb = b + 0.85 * Math.sin(a * 1.15 + i * 2.3); a = na; b = nb; }
    let h = Math.sin(a) * 0.55 + Math.sin(b * 0.9 + a * 0.4) * 0.45;
    h += 0.22 * Math.sin(a * 2.7 + b * 1.9) + 0.09 * Math.sin(a * 6.1 - b * 5.3);
    return h;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hf[y * W + x] = height(x / W, y / H);
  const pal = [ // позиция → цвет (отражённая среда)
    [0.00, [78, 128, 142]], [0.22, [120, 176, 188]], [0.42, [150, 196, 204]], [0.58, [214, 228, 229]],
    [0.70, [236, 214, 198]], [0.80, [226, 150, 112]], [0.88, [246, 214, 190]], [1.00, [255, 250, 244]]];
  const lut = (t) => { t = Math.min(1, Math.max(0, t)); for (let i = 1; i < pal.length; i++) if (t <= pal[i][0]) { const [t0, c0] = pal[i - 1], [t1, c1] = pal[i], k = (t - t0) / (t1 - t0); return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k]; } return pal[pal.length - 1][1]; };
  const L = [-0.5, -0.6, 0.62], ln = Math.hypot(...L); L[0] /= ln; L[1] /= ln; L[2] /= ln;
  for (let y = 0; y < H; y++) {
    const v = y / H;
    const amp = ss(0.27, 0.5, v + 0.04 * Math.sin(v * 17)) * (1 - 0.35 * ss(0.8, 1, v));   // нет волн в небе
    for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / W;
      const hx = (hf[y * W + Math.min(W - 1, x + 2)] - hf[y * W + Math.max(0, x - 2)]) * 0.5;
      const hy = (hf[Math.min(H - 1, y + 2) * W + x] - hf[Math.max(0, y - 2) * W + x]) * 0.5;
      const gs = 14 * amp;
      let nx = -hx * gs, ny = -hy * gs, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      // небо
      const sky = [208 + 18 * v - 4 * u, 217 + 6 * v, 218 - 6 * v];
      // вода: палитра по наклону + освещение
      const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const env = 0.38 + 1.25 * (-ny * 0.9 + nx * 0.6) + 0.25 * (hf[i]) * amp + (v - 0.55) * 0.35;
      const c = lut(env);
      const hx_ = L[0], hy_ = L[1], hz_ = L[2] + 1, hl = Math.hypot(hx_, hy_, hz_);
      const sp = Math.pow(Math.max(0, (nx * hx_ + ny * hy_ + nz * hz_) / hl), 60) * 0.9 + Math.pow(Math.max(0, (-nx * 0.5 + ny * 0.7 + nz) / 1.3), 80) * 0.5;
      const lit = 0.82 + 0.3 * diff;
      const k = ss(0.0, 1.0, amp * 1.6);
      let r = sky[0] * (1 - k) + c[0] * lit * k + 255 * sp * k, g = sky[1] * (1 - k) + c[1] * lit * k + 255 * sp * k, b = sky[2] * (1 - k) + c[2] * lit * k + 255 * sp * k;
      // молочная дымка над горизонтом волн и зерно
      const haze = 0.45 * (1 - ss(0.3, 0.52, v)) * k;
      r += (236 - r) * haze; g += (238 - g) * haze; b += (236 - b) * haze;
      const n = ((x * 1973 + y * 9277) % 255) / 255 - 0.5;
      d[i * 4] = r + n * 3; d[i * 4 + 1] = g + n * 3; d[i * 4 + 2] = b + n * 3; d[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
