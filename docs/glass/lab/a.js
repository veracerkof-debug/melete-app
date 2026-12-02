// Вариант A — усиленный SVG: backdrop-filter: blur() url(#f) saturate().
// Карта смещения = (1) сгиб кромки A·(1−t)^γ (фон берётся из глубины, полоса складывается) + (2) линза всего тела (фон «сползает» к центру, k·r).
// Три смещения RGB (дисперсия), блик Френеля (кромка ярче), внутренняя тень, второй свет с противоположной стороны.
import { SHAPES, params, opts, initScene, startDriver, listenParams } from './common.js';
const scene = initScene(), NS = 'http://www.w3.org/2000/svg', defs = document.getElementById('defs');
const LX = -0.6, LY = -0.8;
function sdRound(px, py, w, h, r) {
  const qx = Math.abs(px - w / 2) - (w / 2 - r), qy = Math.abs(py - h / 2) - (h / 2 - r), ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r; let gx, gy;
  if (qx > 0 || qy > 0) { gx = Math.sign(px - w / 2) * ox; gy = Math.sign(py - h / 2) * oy; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; }
  else if (qx > qy) { gx = Math.sign(px - w / 2); gy = 0; } else { gx = 0; gy = Math.sign(py - h / 2); }
  return { dist, gx, gy };
}
const bezelOf = (s) => Math.min(s.id === 'card' || s.id === 'pill' ? 26 : 18, Math.min(s.w, s.h) * 0.42);
// Карты считаются в 2× по размеру (DPR 2): иначе кромка ломаная на ретине. Смещения нормированы на maxD (px), scale фильтра = 2·maxD·сила.
function maps(s, body) {
  const S = 2, w = s.w * S, h = s.h * S, r = s.r * S, bz = bezelOf(s) * S, A = bezelOf(s) * 2.0 * S, kb = 0.075 * body;
  const maxD = A + kb * Math.hypot(w / 2, h / 2);
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cd = mk(), cs = mk(), cx = cd.getContext('2d'), sx = cs.getContext('2d'), id = cx.createImageData(w, h), is = sx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, { dist, gx, gy } = sdRound(x + 0.5, y + 0.5, w, h, r), depth = -dist;
    let vx = -(x + 0.5 - w / 2) * kb, vy = -(y + 0.5 - h / 2) * kb;        // линза тела: к центру
    let a = 0, v = 255;
    if (depth > 0 && depth < bz) {
      const t = depth / bz, m = Math.pow(1 - t, 2.2) * A; vx -= gx * m; vy -= gy * m;
      const k = gx * LX + gy * LY, kp = Math.max(k, 0), kn = Math.max(-k, 0);
      const e1 = (depth / S - 1.0) / 0.8, line = Math.exp(-e1 * e1);       // тонкая яркая линия ≈1.5 px
      const fres = Math.pow(1 - t, 2.6);                                    // Френель: чем ближе к краю, тем светлее
      const wide = 0.30 * fres * (0.35 + 0.9 * kp) + 0.12 * fres * kn;
      const lit = Math.min(1, line * (0.25 + 0.75 * kp) + line * 0.35 * kn + wide);
      // внутренняя тень: с тёмной стороны полоса внутрь на ~1.3 фаски
      const sh = 0.30 * kn * Math.pow(Math.max(0, 1 - depth / (bz * 1.3)), 1.4) * Math.min(1, depth / (1.5 * S));
      if (sh > lit * 0.6) { v = 10; a = 255 * sh; } else a = 255 * lit;
    } else if (depth >= bz && depth < bz * 2.2) {   // хвост внутренней тени
      const kn = Math.max(-(gx * LX + gy * LY), 0), sh = 0.30 * kn * Math.pow(Math.max(0, 1 - depth / (bz * 1.3)), 1.4); if (sh > 0) { v = 10; a = 255 * sh; }
    }
    const R = Math.max(0, Math.min(255, 128 + vx / maxD * 127)), G = Math.max(0, Math.min(255, 128 + vy / maxD * 127));
    id.data[o] = R; id.data[o + 1] = G; id.data[o + 2] = 128; id.data[o + 3] = 255;
    is.data[o] = v; is.data[o + 1] = v; is.data[o + 2] = v; is.data[o + 3] = Math.min(255, a);
  }
  cx.putImageData(id, 0, 0); sx.putImageData(is, 0, 0);
  return { disp: cd.toDataURL(), spec: cs.toDataURL(), maxD: maxD / S };
}
const els = []; let built = {};
function build(s, p) {
  const m = maps(s, p.body), id = 'fa-' + s.id; built[s.id] = m.maxD; document.getElementById(id)?.remove();
  const dm = (res, k) => `<feDisplacementMap data-k="${k}" in="SourceGraphic" in2="d" scale="${(2 * m.maxD * p.s * k).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${res}0"/>`;
  const ch = (res, mx) => `<feColorMatrix in="${res}0" type="matrix" values="${mx}" result="${res}"/>`;
  const cak = (p.ca * 0.16);
  defs.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${s.w}" height="${s.h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${m.disp}" x="0" y="0" width="${s.w}" height="${s.h}" preserveAspectRatio="none" result="d"/>
    ${dm('r', 1 - cak)}${dm('g', 1)}${dm('b', 1 + cak * 1.5)}
    ${ch('r', '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0')}${ch('g', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0')}${ch('b', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0')}
    <feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/><feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="refr"/>
    <feImage href="${m.spec}" x="0" y="0" width="${s.w}" height="${s.h}" preserveAspectRatio="none" result="s0"/>
    <feComponentTransfer in="s0" result="s"><feFuncA type="linear" slope="${(1.25 * p.light).toFixed(3)}"/></feComponentTransfer>
    <feComposite in="s" in2="refr" operator="over"/></filter>`);
  return id;
}
function css(el, s, p) {
  el.style.backdropFilter = el.style.webkitBackdropFilter = `blur(${p.blur}px) url(#fa-${s.id}) saturate(1.2) brightness(1.03)`;
}
function make() {
  for (const s of SHAPES) {
    const el = document.createElement('div'); el.className = 'g';
    el.style.cssText = `position:absolute;left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;border-radius:${s.r}px;z-index:2;background:linear-gradient(135deg,rgba(255,255,255,.14),rgba(255,255,255,.04) 55%);box-shadow:0 8px 24px rgba(20,60,72,.22);transition:transform .18s;`;
    scene.stage.appendChild(el); els.push([el, s]);
    el.addEventListener('pointerdown', () => { el.style.transform = 'scale(.97)'; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => el.addEventListener(e, () => { el.style.transform = ''; }));
  }
  scene.icons.style.zIndex = 5;
}
function apply(p, ch) {
  const t0 = performance.now();
  for (const [el, s] of els) {
    if (!ch || 'body' in ch || 'ca' in ch || !document.getElementById('fa-' + s.id)) { build(s, p); css(el, s, p); }
    else { const f = document.getElementById('fa-' + s.id); f.querySelectorAll('feDisplacementMap').forEach((d) => { const k = +d.dataset.k; d.setAttribute('scale', (2 * built[s.id] * p.s * k).toFixed(2)); }); f.querySelector('feFuncA').setAttribute('slope', (1.25 * p.light).toFixed(3)); css(el, s, p); }
  }
  window.genMs = performance.now() - t0;
}
if (!opts.off) { make(); apply(params); }
window.__ready = true;
startDriver(scene, { move: (dy) => { for (const [el, s] of els) el.style.translate = `0 ${dy}px`; } });
listenParams(apply);
