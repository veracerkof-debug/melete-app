// Анализ обоев (src/core/wallanalysis.js): чистая математика на синтетических пикселях
import { describe, it, expect } from 'vitest';
import { relLum, contrast, encode, decode, pct, dominantColors, edgeDensity, analyzePixels, recommend, contrastAt, AN_W, AN_H, CONTRAST_MIN, DIM_MAX_REC } from '../src/core/wallanalysis.js';
import { bakeKey, scrimOf, bakeScale } from '../src/core/wallbake.js';

const W = AN_W, H = AN_H;
const img = (f) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = f(x, y), i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return d; };
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const flat = (v) => img(() => [v, v, v]);
const noisy = (lo, hi) => img(() => { const v = Math.round(lo + rnd() * (hi - lo)); return [v, v, v]; });
const checker = (a, b, n = 4) => img((x, y) => { const v = ((x / n | 0) + (y / n | 0)) % 2 ? a : b; return [v, v, v]; });

describe('wallanalysis: яркость и контраст', () => {
  it('относительная яркость: чёрное 0, белое 1, зелёное ярче синего', () => {
    expect(relLum(0, 0, 0)).toBe(0); expect(relLum(255, 255, 255)).toBeCloseTo(1, 5); expect(relLum(0, 255, 0)).toBeGreaterThan(relLum(0, 0, 255));
  });
  it('контраст чёрный/белый 21:1, симметричен', () => { expect(contrast(0, 1)).toBeCloseTo(21, 5); expect(contrast(1, 0)).toBeCloseTo(21, 5); });
  it('encode/decode обратимы', () => { [0, 0.002, 0.2, 0.5, 1].forEach((y) => expect(decode(encode(y))).toBeCloseTo(y, 5)); });
  it('процентили', () => { const a = Float32Array.from({ length: 101 }, (_, i) => i / 100); expect(pct(a, 0.05)).toBeCloseTo(0.05); expect(pct(a, 0.5)).toBeCloseTo(0.5); expect(pct(a, 0.95)).toBeCloseTo(0.95); expect(pct(new Float32Array(0), 0.5)).toBe(0.5); });
});

describe('wallanalysis: цвета, края, зоны', () => {
  it('два цвета — два кластера с долями ~половина', () => {
    const c = dominantColors(img((x) => (x < W / 2 ? [200, 30, 30] : [30, 30, 200])), 4);
    expect(c.length).toBe(2); expect(c[0].share + c[1].share).toBeCloseTo(1, 1); expect(c.map((o) => o.hex).sort()).toEqual(['#1e1ec8', '#c81e1e']);
  });
  it('один цвет — один кластер (близкие сливаются)', () => { expect(dominantColors(flat(120), 4)).toEqual([{ hex: '#787878', share: 1 }]); });
  it('края: ровное 0, шахматка много', () => {
    const l = (d) => Float32Array.from({ length: W * H }, (_, i) => d[i * 4] / 255);
    expect(edgeDensity(l(flat(100)), W, H)).toBe(0); expect(edgeDensity(l(checker(0, 255)), W, H)).toBeGreaterThan(0.3);
  });
  it('зоны: светлый верх и тёмный низ', () => {
    const a = analyzePixels(img((x, y) => (y < H * 0.25 ? [240, 240, 240] : y >= H * 0.85 ? [10, 10, 10] : [90, 90, 90])));
    expect(a.zones.top).toBeGreaterThan(0.9); expect(a.zones.bot).toBeLessThan(0.1); expect(a.zones.mid).toBeCloseTo(0.35, 1);
    expect(a.kind).toBe('dark');                                   // зоны расходятся сильно — тема по середине (списки и карточки), а не по среднему
  });
  it('оттенок и насыщенность: красное — hue ~0, серое — sat 0', () => {
    const r = analyzePixels(img(() => [220, 20, 20])), g = analyzePixels(flat(130));
    expect(r.hue === 0 || r.hue > 350 || r.hue < 10).toBe(true); expect(r.sat).toBeGreaterThan(0.8); expect(g.sat).toBe(0);
    expect(analyzePixels(img(() => [20, 200, 20])).hue).toBeGreaterThan(100); expect(analyzePixels(img(() => [20, 200, 20])).hue).toBeLessThan(140);
  });
  it('процентили упорядочены, объект полный', () => {
    const a = analyzePixels(noisy(20, 230));
    expect(a.p5).toBeLessThan(a.p50); expect(a.p50).toBeLessThan(a.p95);
    ['lum', 'sd', 'p5', 'p50', 'p95', 'zones', 'colors', 'hue', 'sat', 'busy', 'dimRec', 'blurRec', 'fillBoost', 'textBoost', 'kind'].forEach((k) => expect(a).toHaveProperty(k));
  });
  it('пусто — null', () => expect(analyzePixels(new Uint8ClampedArray(0), 0, 0)).toBeNull());
});

describe('wallanalysis: рекомендации', () => {
  const lightSmooth = analyzePixels(flat(235)), darkSmooth = analyzePixels(flat(25));
  const lightBusy = analyzePixels(checker(250, 120)), darkBusy = analyzePixels(checker(10, 190)), midBusy = analyzePixels(noisy(60, 200));
  it('вид: светлые — light, тёмные — dark', () => { expect(lightSmooth.kind).toBe('light'); expect(darkSmooth.kind).toBe('dark'); });
  it('светлые гладкие + светлая тема — малое затемнение и почти без размытия', () => {
    expect(lightSmooth.dimRec).toBeLessThanOrEqual(10); expect(lightSmooth.blurRec).toBeLessThanOrEqual(3); expect(lightSmooth.textBoost).toBe(false);
  });
  it('тёмные гладкие — тоже мало', () => { expect(darkSmooth.dimRec).toBeLessThanOrEqual(10); expect(darkSmooth.blurRec).toBeLessThanOrEqual(3); });
  it('тёмные пёстрые (яркие пятна) — затемнение сильнее и размытие больше, текст усилен', () => {
    expect(darkBusy.dimRec).toBeGreaterThan(darkSmooth.dimRec + 10); expect(darkBusy.blurRec).toBeGreaterThan(darkSmooth.blurRec + 4); expect(darkBusy.textBoost).toBe(true); expect(darkBusy.fillBoost).toBeGreaterThan(0);
  });
  it('светлые пёстрые — больше, чем светлые гладкие', () => { expect(lightBusy.dimRec).toBeGreaterThan(lightSmooth.dimRec); expect(lightBusy.blurRec).toBeGreaterThan(lightSmooth.blurRec); });
  it('размытие растёт с детальностью, в пределах 0..24', () => {
    [lightSmooth, darkBusy, midBusy, lightBusy].forEach((a) => { expect(a.blurRec).toBeGreaterThanOrEqual(0); expect(a.blurRec).toBeLessThanOrEqual(24); expect(a.dimRec).toBeLessThanOrEqual(DIM_MAX_REC); });
  });
  it('контраст ≥ 4.5 достижим: при рекомендованном затемнении (кроме предельных обоев) и всегда на 60 % для тёмных пятен', () => {
    [lightSmooth, darkSmooth, darkBusy, lightBusy, midBusy].forEach((a) => {
      const reach = [...Array(61).keys()].some((d) => contrastAt(a, a.kind, d / 100) >= CONTRAST_MIN);
      if (reach) expect(contrastAt(a, a.kind, a.dimRec / 100)).toBeGreaterThanOrEqual(CONTRAST_MIN);
    });
    expect(contrastAt(darkBusy, 'dark', 0.6)).toBeGreaterThanOrEqual(CONTRAST_MIN);
  });
  it('рекомендация монотонна: светлее пятна — затемнение не меньше (тёмная тема)', () => {
    const mk = (hi) => ({ p5: 0.01, p95: hi, kind: 'dark', busy: 0.2 });
    let prev = -1; [0.02, 0.1, 0.3, 0.6, 0.9].forEach((y) => { const d = recommend(mk(y)).dimRec; expect(d).toBeGreaterThanOrEqual(prev); prev = d; });
  });
  it('«Матовое» (extra 0) требует затемнения не меньше, чем «Прозрачное» (extra .2)', () => {
    const an = { p5: 0.3, p95: 0.7, kind: 'dark', busy: 0 };
    expect(recommend(an, { extra: 0 }).dimRec).toBeGreaterThanOrEqual(recommend(an, { extra: 0.2 }).dimRec);
  });
  it('средняя яркость включает усиление текста', () => { expect(recommend({ p5: 0.2, p95: 0.5, kind: 'light', busy: 0 }).textBoost).toBe(true); });
});

describe('wallbake: ключ кэша', () => {
  it('ключ зависит от версии, затемнения, размытия и скрима', () => {
    const k = bakeKey(5, 30, 4, 'white');
    expect(bakeKey(5, 30, 4, 'white')).toBe(k); expect(bakeKey(6, 30, 4, 'white')).not.toBe(k); expect(bakeKey(5, 31, 4, 'white')).not.toBe(k); expect(bakeKey(5, 30, 5, 'white')).not.toBe(k); expect(bakeKey(5, 30, 4, 'black')).not.toBe(k);
  });
  it('скрим по виду, масштаб по размытию', () => { expect(scrimOf('dark')).toBe('black'); expect(scrimOf('light')).toBe('white'); expect(scrimOf(null)).toBeNull(); expect(bakeScale(0)).toBe(1); expect(bakeScale(4)).toBe(0.5); expect(bakeScale(20)).toBe(0.25); });
});
