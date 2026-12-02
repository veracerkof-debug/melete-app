// «Жидкое стекло» — общее чистое для движка, касания и органов управления (liquidglass.js, glasstouch.js, glasscontrols.js).
// Без обращений к документу: проверяется юнит-тестами (tests/glassutil.test.js). Цель — стекло ничего не делает на каждое
// изменение страницы: наблюдатели просыпаются только от записей, где что-то из нужного, а не от собственных вставок стекла.

// Служебные элементы самого стекла: их вставка и удаление — не повод пересчитывать что-либо
const DECOR = /(?:^|\s)(?:gl-glow|gl-lens|glpill)(?:\s|$)/;
export const isDecor = (n) => !!n && n.nodeType === 1 && typeof n.className === 'string' && DECOR.test(n.className);

// Элемент n сам подходит под селектор sel или содержит подходящий (n.matches / n.querySelector — как у Element)
export function hitsSelector(n, sel) {
  if (!n || n.nodeType !== 1 || isDecor(n)) return false;
  try {
    if (typeof n.matches === 'function' && n.matches(sel)) return true;
    return typeof n.querySelector === 'function' && !!n.querySelector(sel);
  } catch { return false; }
}

// Есть ли среди записей MutationObserver хоть одна «по делу».
//   sel — добавленные или удалённые элементы, подходящие под селектор (сами или внутри);
//   inside — запись внутри нужного места: childList у цели, для которой inside(target) истинно (например, цель внутри .seg);
//   attr — запись об атрибуте, для которой attr(record) истинно.
// Вставки и удаления служебных элементов стекла (isDecor) не считаются.
export function relevantRecords(records, { sel = '', inside = null, attr = null } = {}) {
  for (const m of records) {
    if (m.type === 'attributes') { if (attr && attr(m)) return true; continue; }
    if (m.type !== 'childList') continue;
    const nodes = [...(m.addedNodes || []), ...(m.removedNodes || [])].filter((n) => n.nodeType === 1 && !isDecor(n));
    if (!nodes.length) continue;
    if (inside && inside(m.target)) return true;
    if (sel && nodes.some((n) => hitsSelector(n, sel))) return true;
  }
  return false;
}

// Один вызов в кадр: run() запрашивает fn на ближайший кадр (повторные вызовы до кадра схлопываются), cancel() отменяет
export function frameOnce(fn, raf = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null), caf = (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null)) {
  let id = 0;
  return {
    run() { if (id || !raf) return; id = raf((t) => { id = 0; fn(t); }); },
    cancel() { if (id && caf) caf(id); id = 0; },
    get pending() { return !!id; },
  };
}

// Кэш с вытеснением давнего (LRU): get освежает ключ; trim(max, busy) убирает самые давние, кроме занятых busy(value);
// onDrop(value) — освободить (убрать узел фильтра). Для карт преломления: ключ — размер и радиус
export function lruCache() {
  const m = new Map();
  return {
    get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
    set(k, v) { m.delete(k); m.set(k, v); },
    delete(k) { return m.delete(k); },
    has: (k) => m.has(k),
    get size() { return m.size; },
    values: () => [...m.values()],
    trim(max, busy = () => false, onDrop = () => {}) {
      const out = [];
      for (const [k, v] of [...m]) {
        if (m.size <= max) break;
        if (busy(v)) continue; // занятый пропускаем, но дальше чистим — иначе один занятый держал бы весь хвост
        m.delete(k); onDrop(v); out.push(k);
      }
      return out;
    },
    clear(onDrop = () => {}) { m.forEach((v) => onDrop(v)); m.clear(); },
  };
}

// Допустимая медиана кадра для авто-отката преломления (мс). ref — самые быстрые кадры ≈ частота экрана.
// ≥ 85 Гц (ref < 12 мс): 1.6 × ref (на 120 Гц ≈ 13 мс — кадр, пропустивший частоту, уже заметен), но не выше 24 мс.
// Иначе (60 Гц, экономия 30–48 Гц): не ниже 24 мс и 1.6 × ref, чтобы на медленном экране откат не срабатывал ложно.
export const frameLimit = (ref) => (ref < 12 ? Math.min(24, Math.max(12, ref * 1.6)) : Math.max(24, ref * 1.6));

// ---------- Преломление 2: класс устройства, бюджет, размеры фаски (чистое, проверяется tests/glassutil.test.js) ----------
// Класс устройства: weak — преломление выключено совсем (html.lite, память ≤ 4 ГБ, ≤ 4 ядер); high — разрешена хроматическая
// аберрация на крупных панелях (память ≥ 6 ГБ или не сообщается, ≥ 8 ядер); иначе normal.
export function deviceClass({ mem = 0, cores = 0, lite = false } = {}) {
  if (lite || (mem && mem <= 4) || (cores && cores <= 4)) return 'weak';
  if (cores >= 8 && (!mem || mem >= 6)) return 'high';
  return 'normal';
}
// Бюджет одновременных линз. level — ступень отката: 0 всё, 1 только панели (малые сняты), 2 ничего
export const LG_BIG = 3, LG_SMALL = 10, BIG_AREA = 25000;
export function budgetFor(cls, level = 0) {
  if (cls === 'weak' || level >= 2) return { big: 0, small: 0 };
  return { big: LG_BIG, small: level >= 1 ? 0 : LG_SMALL };
}
export const nextLevel = (level) => Math.min(2, level + 1);
// Выбор целей. items: {id, big (панель/крупное), order (приоритет селектора), dist (до «центра внимания»), keep (уже линза)};
// крупные: уже включённые, потом по order и dist; малые: уже включённые, потом по dist. Возвращает id в порядке выбора
export function pickTargets(items, budget) {
  const cmp = (a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || (a.order || 0) - (b.order || 0) || a.dist - b.dist;
  const big = items.filter((i) => i.big).sort(cmp).slice(0, budget.big);
  const small = items.filter((i) => !i.big).sort((a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || a.dist - b.dist).slice(0, budget.small);
  return [...big, ...small].map((i) => i.id);
}
// Список, а не отдельные кнопки: у родителя слишком много одинаковых детей — такие не преломляем
export const listLike = (sameSiblings, max = 8) => sameSiblings > max;
// Прозрачность из вычисленного цвета: rgba(r,g,b,a), rgb(...) или color(srgb r g b / a); «transparent» — 0
export function alphaOf(c) {
  if (!c || c === 'transparent') return 0;
  const m = /\/\s*([\d.]+)(%?)\s*\)/.exec(c);
  if (m) return Math.min(1, +m[1] / (m[2] ? 100 : 1));
  const r = /^rgba\(\s*[^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(c);
  return r ? Math.min(1, +r[1]) : 1;
}
// Размер фаски (px) и сила смещения на краю. big — панель или крупное; кромка 14–22 px у крупных, 8–10 у малых
export function bezelFor(w, h, big) {
  const m = Math.min(w, h);
  const b = big ? Math.max(14, Math.min(22, Math.round(m * 0.3))) : Math.max(8, Math.min(10, Math.round(m * 0.22)));
  return Math.max(4, Math.min(b, Math.floor(m / 2) - 1));
}
export const peakFor = (bezel, big) => Math.round(bezel * (big ? 1.2 : 1.05) * 10) / 10;
export const lgKey = (w, h, r, big, ca) => w + 'x' + h + 'r' + r + (big ? 'B' : 's') + (ca ? 'c' : '');
