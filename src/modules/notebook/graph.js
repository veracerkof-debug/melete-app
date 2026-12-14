// «Блокнот» → экран «Связи»: рисует граф на canvas и ведёт его пальцем. Модель и раскладка — src/music/notebookgraph.js (без DOM).
// Жесты (docs/gestures.md): перетащить узел — узел едет, соседи подтягиваются; перетащить пустое место — сдвиг; щипок двумя пальцами — масштаб;
// касание узла — открыть (страницу, песню, сет-лист); колесо мыши — масштаб. Раскладка считается в requestAnimationFrame не дольше 8 мс за кадр
// и гаснет за MAX_TICKS шагов; когда всё стоит, кадры не рисуются (батарея).
import { createLayout, reheat, settled, run, bounds, hitNode, radiusOf, neighborsOf } from '../../music/notebookgraph.js';

const TAP_PX = 8, TAP_MS = 500, K_MIN = 0.12, K_MAX = 4, LABEL_MAX = 160;

export function mountGraph(box, { onTap, label = (n) => n.title, log = () => {} } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'nbgcv';
  box.appendChild(cv);
  const g2 = cv.getContext('2d');
  let model = { nodes: [], edges: [] }, L = createLayout(model), nb = [], hl = -1, hlSet = null, focus = -1;
  let w = 0, h = 0, dpr = 1, k = 1, tx = 0, ty = 0, raf = 0, touched = false, fitted = false, col = null, dead = false;
  const ptr = new Map();
  let mode = null; // { kind: 'drag'|'pan'|'pinch', ... }

  // Цвета темы: токен → готовый rgb через пробный элемент (canvas не понимает var() и смешанные цвета темы)
  const colors = () => {
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    box.appendChild(probe);
    const v = (n, d) => { probe.style.color = d; probe.style.color = 'var(' + n + ')'; return getComputedStyle(probe).color || d; };
    const out = { page: v('--tint', '#3478f6'), song: v('--ok', '#34c759'), set: v('--gold', '#c9a227'), edge: v('--sep', 'rgba(128,128,128,.35)'), ink: v('--ink', '#111'), bg: v('--cell', '#fff'), dim: v('--l2', '#888'),
      font: (getComputedStyle(box).getPropertyValue('--font') || '').trim() || 'system-ui, sans-serif' };
    probe.remove();
    return out;
  };
  const toLay = (sx, sy) => [(sx - tx) / k, (sy - ty) / k];
  const toScr = (i) => [L.x[i] * k + tx, L.y[i] * k + ty];
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function fit(animate = false) {
    if (!L.n || !w || !h) return;
    const b = bounds(L), pad = 36, bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0);
    const nk = Math.max(K_MIN, Math.min(1.6, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh)));
    k = nk; tx = w / 2 - (b.x0 + bw / 2) * k; ty = h / 2 - (b.y0 + bh / 2) * k;
    if (animate) kick();
  }
  function center(i, nk = Math.max(k, 1.2)) { k = Math.min(K_MAX, nk); tx = w / 2 - L.x[i] * k; ty = h / 2 - L.y[i] * k; }

  function draw() {
    if (!w || !h) return;
    if (!col) col = colors();
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    g2.clearRect(0, 0, w, h);
    g2.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
    const { x, y, s, t } = L, hs = hlSet;
    // рёбра одним путём; рёбра выделенного узла — поверх цветом
    g2.lineWidth = 1 / k;
    g2.strokeStyle = col.edge;
    g2.globalAlpha = hs ? 0.35 : 1;
    g2.beginPath();
    for (let e = 0; e < s.length; e++) { g2.moveTo(x[s[e]], y[s[e]]); g2.lineTo(x[t[e]], y[t[e]]); }
    g2.stroke();
    g2.globalAlpha = 1;
    if (hs) {
      g2.strokeStyle = col.page; g2.lineWidth = 2 / k;
      g2.beginPath();
      for (let e = 0; e < s.length; e++) if (s[e] === hl || t[e] === hl) { g2.moveTo(x[s[e]], y[s[e]]); g2.lineTo(x[t[e]], y[t[e]]); }
      g2.stroke();
    }
    // узлы
    for (let i = 0; i < L.n; i++) {
      const n = nb[i], r = radiusOf(n.deg);
      g2.globalAlpha = n.gone ? 0.45 : hs && !hs.has(i) ? 0.25 : 1;
      g2.fillStyle = n.gone ? col.dim : col[n.kind] || col.page;
      g2.beginPath(); g2.arc(x[i], y[i], r, 0, Math.PI * 2); g2.fill();
      if (i === focus || i === hl) { g2.globalAlpha = 1; g2.lineWidth = 2.5 / k; g2.strokeStyle = col.ink; g2.stroke(); }
    }
    g2.globalAlpha = 1;
    // подписи — в экранных координатах: мало узлов, крупный масштаб, выделенные; только видимые, не больше LABEL_MAX
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    g2.font = '12px ' + col.font; g2.textAlign = 'center'; g2.textBaseline = 'top'; g2.lineJoin = 'round';
    const all = L.n <= 40 || k >= 1.15;
    let shown = 0;
    for (let i = 0; i < L.n && shown < LABEL_MAX; i++) {
      const on = all || (hs && hs.has(i)) || i === focus || (k >= 0.6 && nb[i].deg >= 6);
      if (!on || (hs && !hs.has(i) && !all)) continue;
      const [sx, sy] = toScr(i);
      if (sx < -80 || sx > w + 80 || sy < -20 || sy > h + 20) continue;
      let txt = label(nb[i]);
      if (txt.length > 28) txt = txt.slice(0, 27) + '…';
      const yy = sy + radiusOf(nb[i].deg) * k + 3;
      g2.globalAlpha = hs && !hs.has(i) ? 0.35 : 1;
      g2.lineWidth = 3; g2.strokeStyle = col.bg; g2.strokeText(txt, sx, yy);
      g2.fillStyle = col.ink; g2.fillText(txt, sx, yy);
      shown++;
    }
    g2.globalAlpha = 1;
  }

  function frame() {
    raf = 0;
    if (dead) return;
    if (!settled(L)) run(L, 8, () => performance.now());
    if (!fitted && !touched && (L.ticks >= 80 || settled(L))) { fitted = true; if (focus >= 0) center(focus); else fit(); }
    draw();
    if (!settled(L) || mode) kick();
  }
  function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }

  function setHl(i) { hl = i; hlSet = i >= 0 ? new Set([i, ...neighborsOf(model, i)]) : focus >= 0 ? new Set([focus, ...neighborsOf(model, focus)]) : null; }

  // ---------- касания ----------
  function down(e) {
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
    const [px, py] = local(e);
    ptr.set(e.pointerId, { x: px, y: py });
    touched = true;
    if (ptr.size === 1) {
      const [lx, ly] = toLay(px, py), i = hitNode(L, lx, ly, (18 / k) + 4);
      mode = i >= 0 ? { kind: 'drag', i, x0: px, y0: py, t0: performance.now(), moved: false } : { kind: 'pan', x0: px, y0: py, tx0: tx, ty0: ty, t0: performance.now(), moved: false };
      if (i >= 0) { L.fixed[i] = 1; setHl(i); }
    } else if (ptr.size === 2) {
      if (mode && mode.kind === 'drag') { L.fixed[mode.i] = 0; setHl(-1); }
      const [a, b] = [...ptr.values()], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      mode = { kind: 'pinch', d0: d, k0: k, lay: toLay(mx, my) };
    }
    e.preventDefault();
    kick();
  }
  function move(e) {
    const p = ptr.get(e.pointerId);
    if (!p || !mode) return;
    const [px, py] = local(e);
    p.x = px; p.y = py;
    if (mode.kind === 'drag') {
      if (!mode.moved && Math.hypot(px - mode.x0, py - mode.y0) > TAP_PX) mode.moved = true;
      if (mode.moved) { const [lx, ly] = toLay(px, py); L.x[mode.i] = lx; L.y[mode.i] = ly; reheat(L, 0.25); }
    } else if (mode.kind === 'pan') {
      if (!mode.moved && Math.hypot(px - mode.x0, py - mode.y0) > TAP_PX) mode.moved = true;
      if (mode.moved) { tx = mode.tx0 + px - mode.x0; ty = mode.ty0 + py - mode.y0; }
    } else if (mode.kind === 'pinch' && ptr.size >= 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      k = Math.max(K_MIN, Math.min(K_MAX, mode.k0 * d / mode.d0));
      tx = mx - mode.lay[0] * k; ty = my - mode.lay[1] * k;
    }
    e.preventDefault();
    kick();
  }
  function up(e) {
    if (!ptr.has(e.pointerId)) return;
    ptr.delete(e.pointerId);
    try { cv.releasePointerCapture(e.pointerId); } catch { /* */ }
    const m = mode;
    if (m && m.kind === 'drag') {
      L.fixed[m.i] = 0;
      setHl(-1);
      if (!m.moved && performance.now() - m.t0 < TAP_MS && e.type === 'pointerup') { const n = nb[m.i]; log('узел открыт касанием (' + n.kind + ')'); if (onTap) onTap(n); }
    }
    if (ptr.size === 1 && m && m.kind === 'pinch') { const [q] = [...ptr.values()]; mode = { kind: 'pan', x0: q.x, y0: q.y, tx0: tx, ty0: ty, t0: performance.now(), moved: true }; }
    else if (!ptr.size) mode = null;
    kick();
  }
  function wheel(e) {
    e.preventDefault();
    const [px, py] = local(e), [lx, ly] = toLay(px, py);
    k = Math.max(K_MIN, Math.min(K_MAX, k * Math.exp(-e.deltaY * 0.0015)));
    tx = px - lx * k; ty = py - ly * k; touched = true;
    kick();
  }
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', wheel, { passive: false });

  function size() {
    const r = box.getBoundingClientRect(), nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (nw === w && nh === h && cv.width === Math.round(nw * dpr)) return;
    const first = !w;
    if (!first) { tx += (nw - w) / 2; ty += (nh - h) / 2; } else { tx = nw / 2; ty = nh / 2; }
    w = nw; h = nh;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    kick();
  }
  let ro = null;
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(size); ro.observe(box); }
  size();

  const api = {
    // Новая модель (фильтр, данные); места узлов с теми же ключами сохраняются; focusKey — выделенная страница
    set(m, focusKey = null) {
      const t0 = performance.now();
      model = m; nb = m.nodes; L = createLayout(m, L.n ? L : null);
      focus = focusKey ? nb.findIndex((n) => n.key === focusKey) : -1;
      setHl(-1); col = null;
      if (L.alpha >= 1) { fitted = false; touched = false; } // новая раскладка — снова вписать в окно
      kick();
      log('граф: узлов ' + nb.length + ', связей ' + m.edges.length + ', подготовка ' + Math.round(performance.now() - t0) + ' мс');
    },
    fit() { fit(true); },
    // для проверок: экранные координаты узла по ключу (относительно canvas) или null
    screenOf(key) { const i = nb.findIndex((n) => n.key === key); if (i < 0) return null; const [sx, sy] = toScr(i); return { x: sx, y: sy }; },
    settle() { let guard = 0; while (!settled(L) && guard++ < 2000) run(L, 1000, () => performance.now()); fitted = true; if (focus >= 0) center(focus); else fit(); draw(); },
    get layout() { return L; },
    destroy() {
      dead = true;
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (ro) { try { ro.disconnect(); } catch { /* */ } ro = null; }
      cv.remove();
    },
  };
  box.__graph = api;
  return api;
}
