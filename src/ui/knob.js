// Крутилка (слово автора 12.12.2026: большие, интуитивные, гибкие; вместо ползунков в настройках пэдов). Ведёшь пальцем вверх —
// больше, вниз — меньше; двойное касание — к значению по умолчанию; стрелки на клавиатуре — шаг. Кольцо рисует долю, внутри — значение,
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
export function bindKnobs(root) {
  if (bound.has(root)) return;
  bound.add(root);
  let d = null;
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
    d = { el, id: e.pointerId, y0: e.clientY, x0: e.clientX, v0: +el.dataset.kv, h: Math.max(120, el.getBoundingClientRect().height * 2.2), moved: false };
    try { el.setPointerCapture(e.pointerId); } catch { /* */ }
    el.classList.add('drag');
    e.preventDefault();
  });
  root.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dy = d.y0 - e.clientY, dx = e.clientX - d.x0, el = d.el, max = +el.dataset.kmax, min = +el.dataset.kmin;
    if (Math.abs(dy) + Math.abs(dx) > 3) d.moved = true;
    set(el, d.v0 + ((dy + dx * 0.4) / d.h) * (max - min));
  });
  const end = (e) => {
    if (!d || (e && e.pointerId !== d.id)) return;
    const el = d.el; d = null;
    el.classList.remove('drag');
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('dblclick', (e) => { const el = find(e); if (el) { set(el, +el.dataset.kdef, 'input'); el.dispatchEvent(new Event('change', { bubbles: true })); } });
  root.addEventListener('keydown', (e) => {
    const el = find(e); if (!el || !/^Arrow(Up|Right|Down|Left)$/.test(e.key)) return;
    e.preventDefault();
    const st = +el.dataset.kstep || 0.01, dir = /Up|Right/.test(e.key) ? 1 : -1;
    set(el, +el.dataset.kv + dir * st * (e.shiftKey ? 5 : 1), 'input');
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
