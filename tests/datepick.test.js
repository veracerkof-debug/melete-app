// Своя шторка даты и времени (ui/datepick.js, слово автора 13.12.2026): чистые функции — месяц, шаг времени, быстрые даты
import { describe, it, expect } from 'vitest';
import { monthCells, stepMin, minOf, withDay, withMin, quickDates, timeText } from '../src/ui/datepick.js';

describe('месяц', () => {
  it('декабрь 2026 начинается со вторника: одно пустое место (после понедельника), 31 день', () => {
    const c = monthCells(2026, 11);
    expect(c.slice(0, 3)).toEqual([null, 1, 2]);
    expect(c.length).toBe(1 + 31);
  });
  it('февраль 2028 (високосный): 29 дней; понедельник первого — без пустых мест', () => {
    const c = monthCells(2028, 1);
    expect(c.filter(Boolean).length).toBe(29);
    expect(monthCells(2026, 5)[0]).toBe(1); // 1 июня 2026 — понедельник
  });
});
describe('время', () => {
  it('шаг 15 минут, у границ суток останавливается', () => {
    expect(stepMin(21 * 60, 1)).toBe(21 * 60 + 15);
    expect(stepMin(21 * 60, -1)).toBe(21 * 60 - 15);
    expect(stepMin(0, -1)).toBe(0);
    expect(stepMin(23 * 60 + 45, 1)).toBe(23 * 60 + 45);
    expect(stepMin(21 * 60 + 7, 1)).toBe(21 * 60 + 15); // «кривое» время встаёт на сетку
  });
  it('withDay / withMin меняют только своё', () => {
    const ts = new Date(2026, 11, 13, 21, 30).getTime();
    const a = new Date(withDay(ts, 2027, 0, 5));
    expect([a.getFullYear(), a.getMonth(), a.getDate(), a.getHours(), a.getMinutes()]).toEqual([2027, 0, 5, 21, 30]);
    const b = new Date(withMin(ts, 9 * 60 + 15));
    expect([b.getDate(), b.getHours(), b.getMinutes()]).toEqual([13, 9, 15]);
    expect(minOf(ts)).toBe(21 * 60 + 30);
    expect(timeText(9 * 60 + 5)).toBe('09:05');
  });
});
describe('быстрые даты', () => {
  it('сегодня, ближайшие среда и воскресенье (после сегодня), следующее воскресенье', () => {
    const now = new Date(2026, 11, 13, 12).getTime(); // воскресенье 13 декабря 2026
    const q = quickDates(now, now);
    expect(q.map((o) => [o.m, o.d])).toEqual([[11, 13], [11, 16], [11, 20], [11, 27]]);
    expect(q[0].today).toBe(true);
    expect(q.slice(1).every((o) => !o.today)).toBe(true);
  });
  it('в среду «ближайшая среда» — через неделю', () => {
    const now = new Date(2026, 11, 16, 9).getTime(); // среда
    const q = quickDates(now, now);
    expect(q.map((o) => [o.m, o.d])).toEqual([[11, 16], [11, 20], [11, 23], [11, 27]]);
  });
});
