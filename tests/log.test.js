// Технический журнал: хранится не дольше 3 часов и не больше заданного объёма; текст — «время [раздел] сообщение»
import { describe, it, expect } from 'vitest';
import { trim, logText, errText, KEEP_MS, log, entries, clearLog } from '../src/core/log.js';

describe('журнал', () => {
  it('старое уходит по времени', () => {
    const now = 10 * 3600e3, arr = [[now - KEEP_MS - 1, 'i', 'a', 'old'], [now - 1000, 'i', 'a', 'new']];
    expect(trim(arr, now).map((l) => l[3])).toEqual(['new']);
  });
  it('лишнее уходит по объёму — с начала', () => {
    const now = Date.now(), arr = Array.from({ length: 10 }, (_, i) => [now, 'i', 'a', 'x'.repeat(76) + i]);
    const out = trim(arr, now, KEEP_MS, 400);
    expect(out.length).toBe(3); // строка — 77 знаков + 24 на время и раздел: в 400 помещаются три
    expect(out.at(-1)[3].endsWith('9')).toBe(true);
  });
  it('текст: время, уровень, раздел', () => {
    const t = new Date(2026, 9, 7, 14, 2, 11).getTime();
    expect(logText([[t, 'i', 'pdf', 'открыт'], [t, 'e', 'js', 'сбой']])).toBe('14:02:11 [pdf] открыт\n14:02:11 !! [js] сбой');
  });
  it('ошибка словами: имя, сообщение, стек без адреса', () => {
    const e = new TypeError('x is undefined');
    e.stack = 'TypeError: x is undefined\n    at f (https://localhost/assets/index-1.js:10:5)';
    expect(errText(e)).toBe('TypeError: x is undefined @ at f (/assets/index-1.js:10:5)');
    expect(errText(null)).toBe('unknown');
  });
  it('одинаковая ошибка подряд — одна запись, другая — отдельная', () => {
    clearLog();
    for (let k = 0; k < 50; k++) log('js', 'TypeError: x', 'e');
    log('js', 'RangeError: y', 'e');
    log('app', 'событие', 'i'); log('app', 'событие', 'i'); // обычные события не склеиваются
    const m = entries().map((l) => l[3]);
    expect(m.filter((x) => x.startsWith('TypeError: x')).length).toBe(1);
    expect(m).toContain('TypeError: x ×50');
    expect(m).toContain('RangeError: y');
    expect(m.filter((x) => x === 'событие').length).toBe(2);
  });
});

describe('сворачивание повторов', () => {
  it('чередующиеся одинаковые предупреждения — две записи с ×N, а не сотни', () => {
    const before = entries().length;
    for (let i = 0; i < 20; i++) { log('dupt', 'сбой А', 'w'); log('dupt', 'сбой Б', 'w'); }
    const mine = entries().slice(before).filter((l) => l[2] === 'dupt');
    expect(mine.length).toBe(2);
    expect(mine[0][3]).toMatch(/×20$/);
  });
});
