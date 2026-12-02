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
