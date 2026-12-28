// Крутилка (слово автора 12.12.2026: большие, интуитивные, гибкие; вместо ползунков в настройках пэдов). Ведёшь пальцем по самому кругу
// вправо — больше, влево — меньше (слово автора 20.12.2026, «Движения»: вертикальный свайп и касание рядом — прокрутка страницы);
// двойное касание — к значению по умолчанию; стрелки на клавиатуре — шаг. Кольцо рисует долю, внутри — значение,
// под ним — название. Для вызывающих — как ползунок: у элемента есть data-атрибут вызывающего (data-ak, data-dk…), свойство `value` и
// события input (на ходу) и change (отпустили), поэтому прежние обработчики ползунков работают без правок.
import './knob.css';

const ARC = 'M10.6 37.4A19 19 0 1 1 37.4 37.4'; // дуга 270°: с нижнего левого через верх к нижнему правому
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// o: { attr, k, label, v, min, max, step, text, def, id, big }
export function knobHTML(o) {
  const { attr = 'data-kn', k, label, v, min = 0, max = 1, step = 0.01, text = '', def = v, id = '', big = false } = o;
  const p = clamp((v - min) / (max - min || 1), 0, 1);
  return '<div class="knob' + (big ? ' big' : '') + '" role="slider" tabindex="0" ' + attr + '="' + k + '" data-kmin="' + min + '" data-kmax="' + max + '" data-kstep="' + step + '" data-kdef="' + def +
    '" data-kv="' + v + '" aria-label="' + label + '" aria-valuemin="' + min + '" aria-valuemax="' + max + '" aria-valuenow="' + v + '" aria-valuetext="' + text + '" style="--p:' + p.toFixed(4) + '">' +
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="kt" d="' + ARC + '"/><path class="kv" d="' + ARC + '" pathLength="100"/></svg>' +
    '<b class="num"' + (id ? ' id="' + id + '"' : '') + '>' + text + '</b><span>' + label + '</span></div>';
}

const bound = new WeakSet();
// Подключить к корню окна один раз; перерисовка окна внутри корня крутилкам не мешает (делегирование)
// free — крутить в любую сторону (там, где страница не прокручивается: Сцена)
export function bindKnobs(root, { free = false } = {}) {
  if (bound.has(root)) return;
  bound.add(root);
  const set = (el, v, ev) => {
    const min = +el.dataset.kmin, max = +el.dataset.kmax, st = +el.dataset.kstep || 0.01;
    v = clamp(Math.round(v / st) * st, min, max);
    v = +v.toFixed(6);
    if (el.value === v && ev !== 'change') return;
    el.value = v; el.dataset.kv = v;
    el.style.setProperty('--p', ((v - min) / (max - min || 1)).toFixed(4));
    el.setAttribute('aria-valuenow', v);
    el.dispatchEvent(new Event(ev || 'input', { bubbles: true }));
  };
  const find = (e) => e.target.closest && e.target.closest('.knob');
  root.addEventListener('pointerdown', (e) => {
    const el = find(e); if (!el || (e.button != null && e.button > 0)) return;
    const svg = e.target.closest('svg'); if (!svg) return; // подпись под кругом — не крутилка: касание рядом ничего не меняет
    // весь ход — около 2,8 диаметра круга (не меньше 160 px), чтобы ширина колонки не меняла чувствительность
    const v0 = +el.dataset.kv, max = +el.dataset.kmax, min = +el.dataset.kmin, h = Math.max(160, svg.getBoundingClientRect().width * 2.8);
    knobDrag(e, el, {
      free,
      move: (dx) => set(el, v0 + (dx / h) * (max - min)),
      end: (act) => { if (act) el.dispatchEvent(new Event('change', { bubbles: true })); },
    });
  });
  root.addEventListener('dblclick', (e) => { const el = find(e); if (el) { set(el, +el.dataset.kdef, 'input'); el.dispatchEvent(new Event('change', { bubbles: true })); } });
  root.addEventListener('keydown', (e) => {
    const el = find(e); if (!el || !/^Arrow(Up|Right|Down|Left)$/.test(e.key)) return;
    e.preventDefault();
    const st = +el.dataset.kstep || 0.01, dir = /Up|Right/.test(e.key) ? 1 : -1;
    set(el, +el.dataset.kv + dir * st * (e.shiftKey ? 5 : 1), 'input');
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

// Направление жеста по первым пикселям: 'h' — крутить, 'v' — отдать прокрутке, null — ещё не ясно (мёртвая зона)
export const KNOB_DEAD = 7;
export function knobDir(dx, dy, th = KNOB_DEAD) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < th) return null;
  return ax > ay ? 'h' : 'v';
}

// Вращение в любую сторону (слово автора 28.12.2026): вправо и вверх — больше, влево и вниз — меньше. Считается то направление, по которому
// палец сейчас ведёт; повернул палец — ось меняется на ходу. Простая сумма осей не годится: по диагонали вверх-влево она стоит на месте.
export const KNOB_FREE = 3;
export function knobFree(x0, y0, axis = 'h') {
  let x = x0, y = y0, val = 0, wx = 0, wy = 0;
  return (nx, ny) => {
    const dx = nx - x, dy = y - ny;
    x = nx; y = ny; wx += dx; wy += dy;
    val += axis === 'h' ? dx : dy;
    const a = Math.abs(wx), b = Math.abs(wy);
    if (Math.max(a, b) >= 10) {
      if (axis === 'h' && b > a * 1.5) { axis = 'v'; val += wy - wx; }
      else if (axis === 'v' && a > b * 1.5) { axis = 'h'; val += wx - wy; }
      wx = 0; wy = 0;
    }
    return val;
  };
}

// Общий жест крутилки (ui/knob.js, «Сцена», пульт выступления). До решения направления ничего не меняется; вертикальный жест
// отпускается — у крутилок touch-action: pan-y, страницу прокручивает браузер. move(dx, ev) получает сдвиг по горизонтали от точки
// решения (без скачка на мёртвую зону), при free — путь в любую сторону (knobFree); end(act, ev, dir) — act: крутилку крутили; dir null — было касание без движения. Слушает окно, чтобы не потерять палец, ушедший с круга.
export function knobDrag(e, el, { move, end, win = globalThis, free = false, th = free ? KNOB_FREE : KNOB_DEAD } = {}) {
  const id = e.pointerId;
  let x0 = e.clientX, dir = null, turn = null;
  const y0 = e.clientY;
  const off = () => {
    win.removeEventListener('pointermove', mv); win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up);
    if (el.classList) el.classList.remove('drag');
  };
  const mv = (m) => {
    if (m.pointerId !== id) return;
    if (!dir) {
      dir = knobDir(m.clientX - x0, m.clientY - y0, th);
      if (!dir) return;
      if (dir === 'v' && !free) { off(); if (end) end(false, m, 'v'); return; }
      if (free) turn = knobFree(m.clientX, m.clientY, dir);
      x0 = m.clientX;
      try { el.setPointerCapture(id); } catch { /* палец уже отпущен — жест кончится по pointerup */ }
      if (el.classList) el.classList.add('drag');
    }
    if (m.cancelable) m.preventDefault();
    if (move) move(turn ? turn(m.clientX, m.clientY) : m.clientX - x0, m);
  };
  const up = (u) => { if (u.pointerId !== id) return; off(); if (end) end(free ? !!dir : dir === 'h', u, dir); };
  win.addEventListener('pointermove', mv); win.addEventListener('pointerup', up); win.addEventListener('pointercancel', up);
  return { off, dir: () => dir };
}
