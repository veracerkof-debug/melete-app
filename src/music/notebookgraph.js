// «Блокнот»: граф связей — модель (узлы и рёбра) и силовая раскладка. Чистые функции без DOM; рисует и ведёт пальцем src/modules/notebook/graph.js.
// Узлы — страницы блокнота и то, на что они ссылаются (песни, сет-листы); рёбра — ссылки [[…]] из текста блоков (по id; не привязанная
// [[Название]] — по совпадению названия со страницей). Раскладка — своя простая силовая (как d3-force, но без библиотеки): отталкивание по сетке
// соседних клеток (не все пары — 500 узлов на телефоне), пружины рёбер, слабое притяжение к центру; «температура» alpha гаснет за MAX_TICKS шагов.
import { linksIn, normTitle, titleOf, descendantIds, PLAIN_TYPES } from './notebook.js';

export const MAX_TICKS = 300; // потолок шагов раскладки после запуска или правки фильтра
const ALPHA_MIN = 0.001;
const DECAY = 1 - Math.pow(ALPHA_MIN, 1 / MAX_TICKS); // за MAX_TICKS шагов alpha 1 → ALPHA_MIN
const CHARGE = -90, CUT = 160, LINK_LEN = 70, CENTER = 0.04, FRICTION = 0.42;

const KIND = { p: 'page', s: 'song', l: 'set' };
const keyOf = (kind, id) => kind + ':' + id;

// Модель графа.
//   pages — страницы блокнота; songs [{ id, title }]; setlists [{ id, title }] — для названий узлов песен и сет-листов;
//   folder — id страницы: только она и её подстраницы (иначе весь блокнот); ext — показывать песни и сет-листы (по умолчанию да);
//   focus — id страницы: с near — только она и её прямые соседи.
// → { nodes: [{ key, kind: 'page'|'song'|'set', id, title, deg, gone? }], edges: [{ s, t }] (индексы в nodes, без повторов и петель; направление — от ссылающейся) }
export function graphModel(pages, { songs = [], setlists = [], folder = null, ext = true, focus = null, near = false } = {}) {
  const all = Array.isArray(pages) ? pages : [];
  let scope = all;
  if (folder && all.some((p) => p.id === folder)) { const ids = new Set([folder, ...descendantIds(all, folder)]); scope = all.filter((p) => ids.has(p.id)); }
  const byId = new Map(all.map((p) => [p.id, p])), inScope = new Set(scope.map((p) => p.id));
  const byTitle = new Map();
  all.forEach((p) => { const k = normTitle(p.title); if (k && !byTitle.has(k)) byTitle.set(k, p.id); });
  const songOf = new Map(songs.map((s) => [s.id, s])), setOf = new Map(setlists.map((l) => [l.id, l]));
  const nodes = [], index = new Map(), edgeSet = new Set(), edges = [];
  const node = (kind, id, title, gone = false) => {
    const k = keyOf(kind, id);
    if (index.has(k)) return index.get(k);
    const n = { key: k, kind: KIND[kind], id, title: String(title || ''), deg: 0 };
    if (gone) n.gone = true;
    index.set(k, nodes.length); nodes.push(n);
    return nodes.length - 1;
  };
  scope.forEach((p) => node('p', p.id, titleOf(p)));
  scope.forEach((p) => {
    const from = index.get(keyOf('p', p.id));
    p.blocks.forEach((b) => {
      if (!b.text || PLAIN_TYPES.includes(b.t)) return;
      linksIn(b.text).forEach((r) => {
        let to = -1;
        if (r.kind === 'p' || r.kind === 'w') {
          const id = r.kind === 'p' ? r.id : byTitle.get(normTitle(r.title));
          if (!id || id === p.id || !inScope.has(id)) return; // ссылка за пределы папки и на себя — не ребро
          to = node('p', id, titleOf(byId.get(id)));
        } else if (ext && (r.kind === 's' || r.kind === 'l')) {
          const live = r.kind === 's' ? songOf.get(r.id) : setOf.get(r.id);
          to = node(r.kind, r.id, live ? live.title : r.title, !live);
        } else return;
        const a = Math.min(from, to), z = Math.max(from, to), ek = a + '-' + z;
        if (a === z || edgeSet.has(ek)) return;
        edgeSet.add(ek); edges.push({ s: from, t: to });
        nodes[from].deg++; nodes[to].deg++;
      });
    });
  });
  if (!(near && focus && index.has(keyOf('p', focus)))) return { nodes, edges };
  // только текущая и её прямые соседи
  const f = index.get(keyOf('p', focus)), keep = new Set([f]);
  edges.forEach((e) => { if (e.s === f) keep.add(e.t); if (e.t === f) keep.add(e.s); });
  return subGraph({ nodes, edges }, keep);
}
// Подграф по множеству индексов: степени пересчитываются
function subGraph(g, keep) {
  const map = new Map(), nodes = [];
  g.nodes.forEach((n, i) => { if (keep.has(i)) { map.set(i, nodes.length); nodes.push({ ...n, deg: 0 }); } });
  const edges = [];
  g.edges.forEach((e) => { if (map.has(e.s) && map.has(e.t)) { const x = { s: map.get(e.s), t: map.get(e.t) }; edges.push(x); nodes[x.s].deg++; nodes[x.t].deg++; } });
  return { nodes, edges };
}
// Соседи узла i (индексы)
export function neighborsOf(g, i) {
  const out = new Set();
  g.edges.forEach((e) => { if (e.s === i) out.add(e.t); else if (e.t === i) out.add(e.s); });
  return out;
}

/* ---------- раскладка ---------- */

// Раскладка: prev — прежняя (узлы с теми же ключами сохраняют место, чтобы фильтр не перетряхивал картинку).
// Новые узлы — по спирали (детерминированно: одинаковая картинка при одинаковых данных); новый узел рядом с уже стоящим соседом.
export function createLayout(g, prev = null) {
  const n = g.nodes.length;
  const L = { n, x: new Float64Array(n), y: new Float64Array(n), vx: new Float64Array(n), vy: new Float64Array(n), fixed: new Uint8Array(n), alpha: 1, ticks: 0,
    keys: g.nodes.map((x) => x.key), s: Int32Array.from(g.edges.map((e) => e.s)), t: Int32Array.from(g.edges.map((e) => e.t)), str: new Float64Array(g.edges.length) };
  const deg = g.nodes.map((x) => x.deg || 0);
  g.edges.forEach((e, k) => { L.str[k] = 1 / Math.max(1, Math.min(deg[e.s], deg[e.t])); });
  const old = new Map();
  if (prev && prev.keys) prev.keys.forEach((k, i) => old.set(k, i));
  const placed = new Uint8Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const j = old.get(L.keys[i]);
    if (j != null) { L.x[i] = prev.x[j]; L.y[i] = prev.y[j]; placed[i] = 1; kept++; }
  }
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    if (placed[i]) continue;
    let nx = null, ny = null;
    if (kept) for (let k = 0; k < L.s.length; k++) { const o = L.s[k] === i ? L.t[k] : L.t[k] === i ? L.s[k] : -1; if (o >= 0 && placed[o]) { nx = L.x[o]; ny = L.y[o]; break; } }
    const r = 14 * Math.sqrt(0.5 + i), a = i * GOLD;
    if (nx != null) { L.x[i] = nx + Math.cos(a) * 24; L.y[i] = ny + Math.sin(a) * 24; } else { L.x[i] = r * Math.cos(a); L.y[i] = r * Math.sin(a); }
    placed[i] = 1;
  }
  if (kept && kept === n) L.alpha = 0.3; // те же узлы — лёгкое «досаживание», а не новая раскладка
  return L;
}
// Подогреть раскладку (перетаскивание узла, смена фильтра): не ниже a
export function reheat(L, a = 0.3) { if (L.alpha < a) L.alpha = a; L.ticks = 0; }
export const settled = (L) => L.alpha < ALPHA_MIN || L.ticks >= MAX_TICKS;

// Один шаг раскладки. Отталкивание — только в соседних клетках сетки размером CUT (дальние узлы не толкают друг друга:
// O(n) вместо O(n²)); пружины рёбер; притяжение к центру. Закреплённые (перетаскиваемые пальцем) узлы не двигаются.
export function tick(L) {
  const { n, x, y, vx, vy, fixed } = L, alpha = L.alpha;
  if (!n) { L.alpha = 0; return L; }
  // сетка
  const cell = new Map();
  for (let i = 0; i < n; i++) {
    const k = Math.floor(x[i] / CUT) * 65536 + Math.floor(y[i] / CUT);
    const c = cell.get(k);
    if (c) c.push(i); else cell.set(k, [i]);
  }
  const cut2 = CUT * CUT;
  for (const [k, list] of cell) {
    const cx = Math.round(k / 65536), cy = k - cx * 65536;
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const other = cell.get((cx + ox) * 65536 + (cy + oy));
      if (!other) continue;
      for (const i of list) for (const j of other) {
        if (j <= i) continue;
        let dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy;
        if (d2 > cut2) continue;
        if (d2 < 1) { dx = ((i * 7 + j * 13) % 11 - 5) * 0.1 || 0.3; dy = ((i * 3 + j * 5) % 7 - 3) * 0.1 || 0.2; d2 = dx * dx + dy * dy; } // совпавшие точки — детерминированный сдвиг
        const f = CHARGE * alpha / d2;
        vx[i] += dx * f; vy[i] += dy * f; vx[j] -= dx * f; vy[j] -= dy * f;
      }
    }
  }
  // пружины
  const { s, t, str } = L;
  for (let k = 0; k < s.length; k++) {
    const a = s[k], b = t[k];
    let dx = x[b] + vx[b] - x[a] - vx[a], dy = y[b] + vy[b] - y[a] - vy[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - LINK_LEN) / d * alpha * str[k] * 0.5;
    dx *= f; dy *= f;
    vx[b] -= dx; vy[b] -= dy; vx[a] += dx; vy[a] += dy;
  }
  // к центру, трение, шаг
  for (let i = 0; i < n; i++) {
    if (fixed[i]) { vx[i] = 0; vy[i] = 0; continue; }
    vx[i] -= x[i] * CENTER * alpha; vy[i] -= y[i] * CENTER * alpha;
    vx[i] *= FRICTION; vy[i] *= FRICTION;
    x[i] += vx[i]; y[i] += vy[i];
  }
  L.alpha += (0 - L.alpha) * DECAY;
  L.ticks++;
  return L;
}
// Сколько успеть за кадр: шаги, пока не кончится бюджет времени budget мс (хотя бы один); now — часы (performance.now) → число шагов
export function run(L, budget = 8, now = () => Date.now()) {
  const t0 = now();
  let k = 0;
  while (!settled(L)) { tick(L); k++; if (now() - t0 >= budget) break; }
  return k;
}
// Рамка всех узлов: { x0, y0, x1, y1 } (пустой граф — нулевая)
export function bounds(L) {
  if (!L.n) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < L.n; i++) { x0 = Math.min(x0, L.x[i]); x1 = Math.max(x1, L.x[i]); y0 = Math.min(y0, L.y[i]); y1 = Math.max(y1, L.y[i]); }
  return { x0, y0, x1, y1 };
}
// Ближайший узел к точке (px, py) в координатах раскладки не дальше r → индекс или -1
export function hitNode(L, px, py, r) {
  let best = -1, bd = r * r;
  for (let i = 0; i < L.n; i++) { const dx = L.x[i] - px, dy = L.y[i] - py, d = dx * dx + dy * dy; if (d <= bd) { bd = d; best = i; } }
  return best;
}
// Радиус узла по числу связей (в единицах раскладки)
export const radiusOf = (deg) => 5 + Math.min(10, Math.sqrt(deg || 0) * 2);
