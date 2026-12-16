// Разогрев — один раз за занятие (слово автора 02.12.2026: «не предлагать разминку на каждой песне, а с занятием»).
// Занятие — блок расписания на сегодня (core/schedule.js; без своего расписания — блок по дням и времени напоминаний). Окно: за 30 минут до
// начала и до конца блока. Пока занятие не «отмечено» (settings.warmSeen — ключ последнего), приложение предлагает разогрев: кнопка на главной
// называется «Разогрев», а первое начатое в окне занятие открывает выбор разогрева. Пропуск тоже отмечает занятие. Без DOM.
import { planOf, slotsOn, minOf, dateKey } from './schedule.js';
const MIN = 60000, EARLY = 30;

// Занятие сейчас → { key, from, to } | null
export function lessonNow(st, now = Date.now()) {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const d = d0.getTime();
  for (const s of slotsOn(planOf(st || {}), d)) {
    const a = d + minOf(s.from) * MIN, b = d + minOf(s.to) * MIN;
    if (now >= a - EARLY * MIN && now <= b) return { key: dateKey(d) + ':' + (s.rid || s.id), from: a, to: b };
  }
  return null;
}
// Разогрев ещё не предлагали в это занятие → занятие, иначе null (и если разогрев выключен или «только инструменты»)
export function warmPending(st, now = Date.now()) {
  if (!st || st.warmUp === false || st.toolsOnly) return null;
  const l = lessonNow(st, now);
  return l && st.warmSeen !== l.key ? l : null;
}
