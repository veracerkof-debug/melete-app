// «Запечённая кромка» стекла (src/ui/ringmath.js): кольцо у края, внутри прозрачно, шва нет, сила масштабирует фаску.
import { describe, it, expect } from 'vitest';
import { sdf, bevelFor, foldFor, bakeRing, ringKey, quantPos, STRENGTHS } from '../src/ui/ringmath.js';

const wallOf = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, w, h, S: 1, pad: 0 }; };
const grad = (x, y) => [x % 256, y % 256, (x + y) % 256];

describe('ringmath: расстояние до края', () => {
  it('внутри прямоугольника — до ближайшей стороны, нормаль наружу', () => {
    const o = {}; sdf(5, 50, 100, 100, 0, o); expect(o.d).toBe(5); expect(o.nx).toBe(-1); expect(o.ny).toBe(0);
    sdf(50, 98, 100, 100, 0, o); expect(o.d).toBe(2); expect(o.ny).toBe(1);
  });
  it('в углу со скруглением — до дуги', () => {
    const o = {}; sdf(1, 1, 100, 100, 20, o); expect(o.d).toBeCloseTo(20 - Math.hypot(19, 19), 5); expect(o.nx).toBeLessThan(0); expect(o.ny).toBeLessThan(0);
  });
  it('радиус больше половины стороны не ломает расчёт', () => { const o = {}; sdf(50, 20, 100, 40, 999, o); expect(Number.isFinite(o.d)).toBe(true); });
});

describe('ringmath: фаска и сила', () => {
  it('ширина фаски в разумных границах и растёт с силой', () => {
    for (const [w, h] of [[40, 40], [340, 60], [360, 400]]) { const b = bevelFor(w, h); expect(b).toBeGreaterThanOrEqual(5); expect(b).toBeLessThanOrEqual(12); }
    expect(bevelFor(200, 100, 'soft')).toBeLessThanOrEqual(bevelFor(200, 100, 'normal'));
    expect(bevelFor(200, 100, 'normal')).toBeLessThanOrEqual(bevelFor(200, 100, 'strong'));
    expect(foldFor(10, 'soft')).toBeLessThan(foldFor(10, 'strong'));
    expect(Object.keys(STRENGTHS)).toEqual(['soft', 'normal', 'strong']);
  });
});

describe('ringmath: кольцо', () => {
  const wall = wallOf(300, 300, grad), p = { w: 120, h: 60, r: 16, x: 40, y: 40, S: 2, B: 10, A: 9, lift: 0.08, dark: false, hi: 1 };
  const r = bakeRing(wall, p);
  const at = (i, j) => r.data[(j * r.pw + i) * 4 + 3];
  it('размер картинки = размер элемента × масштаб', () => { expect(r.pw).toBe(240); expect(r.ph).toBe(120); expect(r.n).toBeGreaterThan(0); });
  it('внутри прозрачно (alpha 0), на самом краю — плотно', () => {
    expect(at(120, 60)).toBe(0); expect(at(120, 40)).toBe(0);
    expect(at(120, 0)).toBeGreaterThan(150); expect(at(0, 60)).toBeGreaterThan(150);
  });
  it('шва нет: alpha плавно спадает к внутреннему краю полосы', () => {
    const col = []; for (let j = 0; j < 30; j++) col.push(at(120, j)); // от верхнего края внутрь, 15 px при S=2
    for (let j = 1; j < col.length; j++) expect(col[j]).toBeLessThanOrEqual(col[j - 1] + 1);
    expect(col[col.length - 1]).toBe(0);
    expect(col[19]).toBeLessThan(8); // у границы фаски (B·S = 20) почти ноль
  });
  it('срезами по строкам получается то же, что целиком', () => {
    const buf = new Uint8ClampedArray(r.pw * r.ph * 4);
    for (let y = 0; y < r.ph; y += 7) bakeRing(wall, p, y, y + 7, buf);
    expect(Buffer.from(buf).equals(Buffer.from(r.data))).toBe(true);
  });
  it('угол за скруглением остаётся прозрачным', () => { expect(at(0, 0)).toBe(0); });
  it('сторона света: верх-лево светлее, низ-право темнее', () => {
    const lum = (i, j) => { const q = (j * r.pw + i) * 4; return r.data[q] + r.data[q + 1] + r.data[q + 2]; };
    const flat = wallOf(300, 300, () => [128, 128, 128]), rf = bakeRing(flat, p), L = (i, j) => { const q = (j * rf.pw + i) * 4; return rf.data[q] + rf.data[q + 1] + rf.data[q + 2]; };
    expect(L(120, 1)).toBeGreaterThan(L(120, rf.ph - 2)); expect(L(1, 60)).toBeGreaterThan(L(rf.pw - 2, 60));
    expect(lum(120, 1)).toBeGreaterThan(0);
  });
  it('без обоев-различий и без подсветки кольцо ровное: сгиб ничего не меняет', () => {
    const flat = wallOf(300, 300, () => [100, 100, 100]), a = bakeRing(flat, { ...p, A: 0 }), b = bakeRing(flat, { ...p, A: 9 });
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
  });
});

describe('ringmath: ключ', () => {
  it('зависит от размера, положения, обоев, силы и режима', () => {
    const k = ringKey(100, 40, 12, 10, 20, 'w1', 'normal', 'c');
    expect(ringKey(100, 40, 12, 10, 20, 'w1', 'normal', 'c')).toBe(k);
    expect(ringKey(100, 40, 12, 11, 23, 'w1', 'normal', 'c')).toBe(k); // положение квантовано (QPOS = 16): сдвиг ≤ 8 px — тот же ключ
    expect(quantPos(7)).toBe(0); expect(quantPos(9)).toBe(16); expect(quantPos(-9)).toBe(-16);
    for (const o of [ringKey(101, 40, 12, 10, 20, 'w1', 'normal', 'c'), ringKey(100, 40, 12, 10, 36, 'w1', 'normal', 'c'), ringKey(100, 40, 12, 10, 20, 'w2', 'normal', 'c'), ringKey(100, 40, 12, 10, 20, 'w1', 'soft', 'c'), ringKey(100, 40, 12, 10, 20, 'w1', 'normal', 'f')]) expect(o).not.toBe(k);
  });
});
