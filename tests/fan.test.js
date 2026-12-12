import { describe, it, expect } from 'vitest';
import { anglesFor, petalAt, opens, rangeFor, openPxOf, SENS_PX, OPEN_PX, DEAD_PX } from '../src/ui/fan.js';

// Веер инструментов (12.12.2026): геометрия и защита от случайных срабатываний
describe('веер инструментов', () => {
  it('углы лепестков: симметрично, от −84° до +84° для восьми', () => {
    const A = anglesFor(8); expect(A).toHaveLength(8);
    expect(A[0]).toBeCloseTo(-84); expect(A[7]).toBeCloseTo(84); expect(A[3] + A[4]).toBeCloseTo(0);
    expect(anglesFor(1)).toEqual([0]); expect(anglesFor(0)).toEqual([]);
  });
  it('открывается только вверх: короткий жест, жест вбок и вниз — нет', () => {
    expect(opens(0, -OPEN_PX)).toBe(true); expect(opens(5, -60)).toBe(true);
    expect(opens(0, -(OPEN_PX - 4))).toBe(false); expect(opens(80, -40)).toBe(false); expect(opens(0, 50)).toBe(false);
  });
  it('выбор: мёртвая зона у центра и нижняя полуплоскость — ничего; вверх — средний; в сторону — крайний', () => {
    expect(petalAt(0, -(DEAD_PX - 2), 8)).toBeNull(); expect(petalAt(0, 90, 8)).toBeNull();
    const up = petalAt(1, -100, 7); expect(up).toBe(3);           // из семи средний — третий
    expect(petalAt(-100, -10, 8)).toBe(0); expect(petalAt(100, -10, 8)).toBe(7);
    expect(petalAt(0, -100, 0)).toBeNull();
  });
  it('каждый лепесток достижим из своего направления', () => {
    for (const n of [3, 5, 7, 8]) anglesFor(n).forEach((a, i) => { const r = (a * Math.PI) / 180; expect(petalAt(Math.sin(r) * 100, -Math.cos(r) * 100, n), n + ':' + i).toBe(i); });
  });
  it('у правого края веер наклоняется влево и не уходит за экран', () => {
    const R = rangeFor(325, 390); expect(R.hi).toBeLessThan(30); expect(R.lo).toBeLessThan(-80);
    const mid = rangeFor(195, 390); expect(mid.lo).toBeCloseTo(-84, 0); expect(mid.hi).toBeCloseTo(84, 0);
    for (const n of [4, 8]) anglesFor(n, R.lo, R.hi).forEach((a, i) => { const r = (a * Math.PI) / 180; expect(petalAt(Math.sin(r) * 100, -Math.cos(r) * 100, n, R), n + ':' + i).toBe(i); });
  });
  it('порог открытия: по чувствительности, вдвое дальше, пока звучит звук или идёт запись', () => {
    expect(openPxOf(undefined, false)).toBe(OPEN_PX); expect(openPxOf('low', false)).toBe(SENS_PX.low); expect(openPxOf('high', false)).toBe(SENS_PX.high);
    expect(openPxOf('mid', true)).toBe(OPEN_PX * 2); expect(openPxOf('xxx', true)).toBe(OPEN_PX * 2);
    expect(SENS_PX.high).toBeLessThan(SENS_PX.mid); expect(SENS_PX.mid).toBeLessThan(SENS_PX.low);
    expect(opens(0, -(OPEN_PX + 4), OPEN_PX * 2)).toBe(false); expect(opens(0, -(OPEN_PX * 2 + 2), OPEN_PX * 2)).toBe(true);
  });
});
