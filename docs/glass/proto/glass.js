// Генератор карт для SVG-стекла. Чистые функции + canvas.
const convexSquircle = x => Math.pow(1 - Math.pow(1 - x, 4), 0.25);

// Таблица смещений вдоль глубины фаски: x∈[0,1] (0 = край, 1 = конец фаски)
export function displacementTable({ n = 128, ior = 1.5, bezel = 24, thickness = 40, f = convexSquircle }) {
  const mags = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), d = 0.001;
    const slope = (f(Math.min(1, x + d)) - f(Math.max(0, x - d))) / (2 * d) * (thickness / bezel);
    const th1 = Math.atan(Math.abs(slope));        // угол падения (луч вертикальный)
    const th2 = Math.asin(Math.sin(th1) / ior);    // Снеллиус: 1·sin θ1 = n·sin θ2
    mags[i] = Math.tan(th1 - th2) * (f(x) * thickness + thickness * 0.5);
  }
  const max = Math.max(...mags, 1e-6);
  return { mags, max };
}

// Расстояние до скруглённого прямоугольника (знак: <0 внутри) и внутренняя нормаль
function sdRound(px, py, w, h, r) {
  const qx = Math.abs(px - w / 2) - (w / 2 - r), qy = Math.abs(py - h / 2) - (h / 2 - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
  // градиент (наружу)
  let gx, gy;
  if (qx > 0 || qy > 0) { gx = Math.sign(px - w / 2) * ox; gy = Math.sign(py - h / 2) * oy; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; }
  else if (qx > qy) { gx = Math.sign(px - w / 2); gy = 0; } else { gx = 0; gy = Math.sign(py - h / 2); }
  return { dist, gx, gy };
}

export function makeMaps({ w, h, radius, bezel, ior = 1.5, thickness = 40, lightDeg = -60 }) {
  const { mags, max } = displacementTable({ bezel, ior, thickness });
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cd = mk(), cs = mk();
  const id = cd.getContext('2d').createImageData(w, h), is = cs.getContext('2d').createImageData(w, h);
  const L = [Math.cos(lightDeg * Math.PI / 180), Math.sin(lightDeg * Math.PI / 180)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const { dist, gx, gy } = sdRound(x + 0.5, y + 0.5, w, h, radius);
    let r = 128, g = 128, a = 0;
    const depth = -dist;                       // пикселей от края внутрь
    if (depth > 0 && depth < bezel) {
      const m = mags[Math.round(depth / bezel * (mags.length - 1))] / max;
      // выборка со стороны центра: вектор = внутрь = -(наружная нормаль)
      r = 128 + (-gx) * m * 127; g = 128 + (-gy) * m * 127;
      // блик: ободок, зависит от угла нормали и света
      const k = Math.abs(gx * L[0] + gy * L[1]);
      const edge = Math.pow(1 - depth / bezel, 2.2);
      a = Math.min(255, 255 * k * edge * 1.2);
    }
    id.data.set([r, g, 128, 255], o);
    is.data.set([255, 255, 255, a], o);
  }
  cd.getContext('2d').putImageData(id, 0, 0); cs.getContext('2d').putImageData(is, 0, 0);
  return { disp: cd.toDataURL(), spec: cs.toDataURL(), scale: max * 2 };  // 2× — см. ниже
}

// Строит <filter> и возвращает id. ca — хроматическая аберрация (0..0.2)
export function installGlass(svg, id, o) {
  const { disp, spec, scale } = makeMaps(o); const ca = o.ca ?? 0.08;
  const ch = (k, m) => `
    <feDisplacementMap in="SourceGraphic" in2="d" scale="${scale * (1 + k) * (o.strength ?? 1)}" xChannelSelector="R" yChannelSelector="G" result="r${m}"/>
    <feColorMatrix in="r${m}" type="matrix" values="${m === 'R' ? '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' : m === 'G' ? '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' : '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'}" result="c${m}"/>`;
  svg.insertAdjacentHTML('beforeend', `
  <filter id="${id}" x="0" y="0" width="${o.w}" height="${o.h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${disp}" x="0" y="0" width="${o.w}" height="${o.h}" result="d"/>
    ${ch(ca, 'R')}${ch(0, 'G')}${ch(-ca, 'B')}
    <feBlend in="cR" in2="cG" mode="screen" result="rg"/>
    <feBlend in="rg" in2="cB" mode="screen" result="refr"/>
    <feGaussianBlur in="refr" stdDeviation="${o.blur ?? 0.6}" result="soft"/>
    <feImage href="${spec}" x="0" y="0" width="${o.w}" height="${o.h}" result="s"/>
    <feComposite in="s" in2="soft" operator="over"/>
  </filter>`);
}
