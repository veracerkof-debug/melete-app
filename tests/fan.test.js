import { describe, it, expect } from 'vitest';
import { anglesFor, petalAt, opens, rangeFor, openPxOf, layoutFan, petalNear, SENS_PX, OPEN_PX, DEAD_PX } from '../src/ui/fan.js';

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
  // 13.12.2026: кружки налезали друг на друга, подписи обрезались — раскладка зависит от экрана, коробки лепестков не пересекаются и не выходят за край
  it('раскладка: на любом экране и под любым пальцем лепестки не пересекаются и не выходят за экран', () => {
    const bad = [];
    for (const [W, H] of [[320, 640], [360, 740], [390, 844], [412, 915], [768, 1024], [1024, 768]])
      for (const fx of [0.3, 0.5, 0.7]) for (const n of [3, 6, 9]) for (const cy of [H - 40, Math.round(H * 0.6)]) {
        const L = layoutFan(n, W * fx, cy, W, H);
        if (L.v > 0) bad.push([W, H, fx, n, cy, Math.round(L.v)].join('/'));
        expect(L.pts).toHaveLength(n);
      }
    expect(bad).toEqual([]);
  });
  it('раскладка: масштаб — от экрана (узкий мельче, планшет крупнее), углы по порядку', () => {
    expect(layoutFan(8, 160, 600, 320, 640).u).toBeLessThan(layoutFan(8, 195, 700, 390, 844).u);
    expect(layoutFan(8, 384, 900, 768, 1024).u).toBeGreaterThan(1.2);
    const L = layoutFan(8, 195, 780, 390, 844);
    expect(L.pts.every((p) => p.y < 20)).toBe(true); // палец у нижнего края — всё выше него (ниже — только на ширину значка)
    const mid = layoutFan(9, 195, 460, 390, 844);
    expect(mid.full).toBe(true); expect(mid.v).toBe(0); expect(mid.pts.length).toBe(9); // девять лепестков (восемь инструментов и «Ещё») — тоже ровное кольцо
  });
  it('выбор по раскладке: каждый лепесток достижим со своего места, мёртвая зона и промах — ничего', () => {
    const L = layoutFan(9, 195, 760, 390, 844);
    L.pts.forEach((p, i) => expect(petalNear(p.x, p.y - 6 * L.u, L.pts, L.u), String(i)).toBe(i));
    expect(petalNear(0, -10, L.pts, L.u)).toBeNull(); expect(petalNear(0, 60, L.pts, L.u)).toBeNull(); expect(petalNear(0, -L.pts.length * 90, L.pts, L.u)).toBeNull();
  });
  // 15.12.2026: кольцо «разбросано» поверх главной — вместо него панель-сетка, как быстрое меню старого iPhone
  it('панель: ячейки ровной сеткой, внутри панели, панель в экране и над пальцем у нижнего края', () => {
    for (const [W, H] of [[320, 640], [360, 740], [390, 844], [412, 915], [768, 1024]]) for (const n of [3, 5, 8, 9, 12]) {
      const cy = H - 40, cx = W * 0.6, L = layoutFan(n, cx, cy, W, H), P = L.panel;
      expect(L.v, W + 'x' + H + '/' + n).toBe(0);
      expect(cx + P.x).toBeGreaterThanOrEqual(12); expect(cx + P.x + P.w).toBeLessThanOrEqual(W - 12 + 1e-6);
      expect(P.y + P.h).toBeLessThan(0); // над пальцем
      L.pts.forEach((p) => { expect(p.x - p.w / 2).toBeGreaterThanOrEqual(P.x - 1e-6); expect(p.x + p.w / 2).toBeLessThanOrEqual(P.x + P.w + 1e-6); expect(p.y + p.h / 2).toBeLessThanOrEqual(P.y + P.h + 1e-6); });
      L.pts.forEach((p, i) => L.pts.forEach((q, j) => { if (j > i) expect(Math.abs(p.x - q.x) >= p.w - 1e-6 || Math.abs(p.y - q.y) >= p.h - 1e-6).toBe(true); }));
    }
    const nine = layoutFan(9, 195, 800, 390, 844); expect(nine.cols).toBe(3); expect(nine.rows).toBe(3);
    expect(Math.abs(nine.panel.x + nine.panel.w / 2 - (195 - 195))).toBeLessThan(1); // по центру экрана по ширине
    const high = layoutFan(9, 195, 120, 390, 844); expect(high.side).toBe('below'); expect(high.v).toBe(0);
  });
  it('панель: мимо ячеек — ничего', () => {
    const L = layoutFan(9, 195, 800, 390, 844), P = L.panel;
    expect(petalNear(P.x - 20, P.y + 40, L.pts, L.u)).toBeNull(); expect(petalNear(P.x + P.w / 2, P.y - 30, L.pts, L.u)).toBeNull();
    expect(petalNear(L.pts[4].x, L.pts[4].y, L.pts, L.u)).toBe(4);
  });
});
