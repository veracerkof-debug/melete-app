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

import { parseVal, fmtVal, plateText, pickField } from '../src/ui/datepick.js';
describe('поле-плашка: значения как у системных полей', () => {
  const now = new Date(2026, 11, 13, 12).getTime();
  it('разбор: дата, время, дата и время; чужое и несуществующее — null', () => {
    expect(parseVal('date', '2026-12-13')).toBe(new Date(2026, 11, 13, 12).getTime());
    expect(parseVal('date', '2026-02-31')).toBeNull();
    expect(parseVal('date', '')).toBeNull();
    expect(parseVal('time', '07:30', now)).toBe(new Date(2026, 11, 13, 7, 30).getTime());
    expect(parseVal('time', '24:00', now)).toBeNull();
    expect(parseVal('time', '7:30', now)).toBeNull();
    expect(parseVal('datetime', '2026-12-13T19:30')).toBe(new Date(2026, 11, 13, 19, 30).getTime());
    expect(parseVal('datetime', '2026-12-13T25:00')).toBeNull();
  });
  it('запись значения — тот же формат, что у полей (круг без потерь)', () => {
    expect(fmtVal('date', new Date(2027, 0, 5, 3).getTime())).toBe('2027-01-05');
    expect(fmtVal('time', new Date(2026, 11, 13, 7, 5).getTime())).toBe('07:05');
    expect(fmtVal('datetime', new Date(2026, 11, 13, 19, 30).getTime())).toBe('2026-12-13T19:30');
    for (const [k, v] of [['date', '2026-12-31'], ['time', '23:45'], ['datetime', '2026-03-01T00:00']]) expect(fmtVal(k, parseVal(k, v, now))).toBe(v);
  });
  it('подпись плашки: время как есть, пусто — тире, чужой год — с годом', () => {
    expect(plateText('time', '07:30', now)).toBe('07:30');
    expect(plateText('date', '', now)).toBe('—');
    expect(plateText('date', 'мусор', now)).toBe('—');
    expect(plateText('date', '2026-12-16', now)).not.toMatch(/2026/);
    expect(plateText('date', '2027-01-02', now)).toMatch(/2027/);
    expect(plateText('datetime', '2026-12-16T19:30', now)).toMatch(/· 19:30$/);
  });
  it('разметка: плашка с name и value и подписью; обычное поле — только по требованию (Windows/Linux)', () => {
    const h = pickField('time', { name: 'startt', value: '18:00', aria: 'Время начала', step: 5 });
    expect(h).toContain('data-dpf="time"');
    expect(h).toContain('name="startt"');
    expect(h).toContain('value="18:00"');
    expect(h).toContain('aria-label="Время начала: 18:00"');
    expect(h).toContain('data-dpstep="5"');
    const n = pickField('datetime', { value: '2026-12-13T19:30', aria: 'x', native: true });
    expect(n).toContain('type="datetime-local"');
    expect(pickField('time', { value: '09:00', native: true, step: 15 })).toContain('step="900"');
  });
});
