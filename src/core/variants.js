// Варианты (решение автора 24.10.2026, DECISIONS): у новой вещи с несколькими вариантами (звуки, ревербы, виды,
// алгоритмы) в dev-сборке — все варианты и переключатель (Профиль → «Варианты», только в dev), в pre — только
// выбранный автором (pre), без переключателя. Новый вариант без решения автора в pre не уходит: pre = как было.
// Точка выбора: { id, options: [значения], pre — значение для тестеров, apply(app, v) — применить на ходу }.
// Строки: variant.<id>, variant.<id>.<значение>, variant.<id>.hint.
import { CHANNEL } from './update.js';

export const DEV = CHANNEL === 'dev';
const KEY = 'melete.variants';

export const VARIANTS = [
  // захват микрофона лупера (19.12.2026, отчёт автора: «тяжело, треск»): 'sp' — как было (ScriptProcessor в главном потоке), 'wl' — AudioWorklet; pre — как было, пока автор не проверит
  { id: 'looperCap', options: ['sp', 'wl'], pre: 'sp', apply: () => {} },
  // ревербы Airwindows — с 28.10.2026 обычная настройка «Звук пространств» (Настройки → Звук), не вариант
  // подписи под значками вкладок — решено (слово автора 05.11.2026: «оставь и значки, и надписи»): всегда, не вариант
];

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const byId = (id) => VARIANTS.find((x) => x.id === id);

// Значение: pre — всегда выбранное автором; dev — выбранное здесь (иначе как в pre)
export function variant(id) {
  const v = byId(id); if (!v) return null;
  if (!DEV) return v.pre;
  const s = read()[id];
  return v.options.includes(s) ? s : v.pre;
}
export function setVariant(app, id, val) {
  const v = byId(id); if (!DEV || !v || !v.options.includes(val)) return;
  const all = read(); all[id] = val;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* память недоступна — до перезапуска */ }
  v.apply(app, val);
}
// При запуске: применить все (в pre — значения автора)
export function applyVariants(app) { VARIANTS.forEach((v) => { try { v.apply(app, variant(v.id)); } catch { /* звук ещё не готов — применится при создании */ } }); }
