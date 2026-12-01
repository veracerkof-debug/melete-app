import { describe, it, expect } from 'vitest';
import { lessonNow, warmPending } from '../src/core/warmplan.js';

// вторник 2026-12-01; расписание: вт 19:00–20:00
const at = (h, m = 0) => new Date(2026, 11, 1, h, m).getTime();
const st = (extra = {}) => ({ plan: { slots: [{ id: 'a', days: [1], from: '19:00', to: '20:00', title: '' }], off: [], once: {} }, ...extra });

describe('разогрев — раз за занятие', () => {
  it('занятие: за 30 минут до начала и до конца блока, вне окна — нет', () => {
    expect(lessonNow(st(), at(18, 29))).toBeNull();
    expect(lessonNow(st(), at(18, 30))).toMatchObject({ key: '2026-12-01:a' });
    expect(lessonNow(st(), at(19, 40))).toMatchObject({ key: '2026-12-01:a' });
    expect(lessonNow(st(), at(20, 1))).toBeNull();
    expect(lessonNow(st(), at(19, 40) + 86400000)).toBeNull(); // в среду блока нет
  });
  it('предлагается один раз: после отметки молчит, на следующий день снова', () => {
    const s = st();
    expect(warmPending(s, at(19, 5))).toBeTruthy();
    s.warmSeen = '2026-12-01:a';
    expect(warmPending(s, at(19, 30))).toBeNull();
    expect(warmPending(s, at(19, 5) + 7 * 86400000)).toBeTruthy(); // через неделю — новое занятие
  });
  it('выключено в настройках и режим «только инструменты» — не предлагается', () => {
    expect(warmPending(st({ warmUp: false }), at(19, 5))).toBeNull();
    expect(warmPending(st({ toolsOnly: true }), at(19, 5))).toBeNull();
  });
  it('перерыв — занятия нет', () => {
    const s = st(); s.plan.off = [{ id: 'o', from: '2026-12-01', to: '2026-12-03', title: '' }];
    expect(warmPending(s, at(19, 5))).toBeNull();
  });
});
