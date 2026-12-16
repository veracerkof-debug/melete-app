// Обои «Жидкого стекла»: чистые функции (src/core/wallpaper.js)
import { describe, it, expect } from 'vitest';
import { normGlass, fitSize, meanLum, lumKind, lumSpread, isBusy, effTheme, DIM_DEF, DIM_MAX, BLUR_MAX } from '../src/core/wallpaper.js';
import { isSyncKey, kindOf } from '../src/core/settingssync.js';

describe('wallpaper: настройки стекла', () => {
  it('умолчания', () => { expect(normGlass({})).toEqual({ mode: 'clear', dim: DIM_DEF, blur: 0 }); expect(normGlass(null).mode).toBe('clear'); });
  it('режим: только frost, остальное — clear', () => { expect(normGlass({ glassMode: 'frost' }).mode).toBe('frost'); expect(normGlass({ glassMode: 'x' }).mode).toBe('clear'); });
  it('границы и мусор', () => {
    expect(normGlass({ glassWallDim: 999, glassWallBlur: 999 })).toMatchObject({ dim: DIM_MAX, blur: BLUR_MAX });
    expect(normGlass({ glassWallDim: -5, glassWallBlur: -1 })).toMatchObject({ dim: 0, blur: 0 });
    expect(normGlass({ glassWallDim: 'abc', glassWallBlur: NaN })).toMatchObject({ dim: DIM_DEF, blur: 0 });
    expect(normGlass({ glassWallDim: 10.6 }).dim).toBe(11);
  });
  it('значения ходят в синхронизации, картинки в настройках нет', () => {
    ['glassMode', 'glassWallDim', 'glassWallBlur'].forEach((k) => expect(isSyncKey(k)).toBe(true));
    expect(kindOf('glassWall')).not.toBe('sync');
  });
});

describe('wallpaper: размер', () => {
  it('большое уменьшается по длинной стороне', () => { expect(fitSize(6000, 4000)).toEqual({ w: 1440, h: 960 }); expect(fitSize(4000, 6000)).toEqual({ w: 960, h: 1440 }); });
  it('малое не увеличивается', () => expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 }));
  it('нулевое и мусор', () => { expect(fitSize(0, 5)).toEqual({ w: 0, h: 0 }); expect(fitSize(NaN, 5).w).toBe(0); });
  it('узкая полоса не даёт нулевую сторону', () => expect(fitSize(10000, 1).h).toBe(1));
});

describe('wallpaper: яркость', () => {
  const px = (r, g, b, a = 255) => new Uint8ClampedArray([r, g, b, a]);
  it('чёрное тёмное, белое светлое', () => { expect(lumKind(meanLum(px(0, 0, 0)))).toBe('dark'); expect(lumKind(meanLum(px(255, 255, 255)))).toBe('light'); });
  it('зелёное светлее синего', () => expect(meanLum(px(0, 255, 0))).toBeGreaterThan(meanLum(px(0, 0, 255))));
  it('пусто — середина', () => expect(meanLum(new Uint8ClampedArray(0))).toBe(0.5));
  it('прозрачное — середина', () => expect(meanLum(px(0, 0, 0, 0))).toBeCloseTo(0.5));
});

describe('wallpaper: эффективная тема и пёстрые обои', () => {
  const g = { glass: true };
  it('тёмные обои — тёмная, светлые — светлая, при любой выбранной теме', () => {
    ['system', 'light', 'dark', 'paper', 'oled'].forEach((th) => { expect(effTheme({ ...g, theme: th }, 'dark')).toBe('dark'); expect(effTheme({ ...g, theme: th }, 'light')).toBe('light'); });
  });
  it('без обоев, без стекла и в «Минимале» — выбранная тема (null)', () => {
    expect(effTheme(g, null)).toBeNull(); expect(effTheme({ glass: false }, 'dark')).toBeNull(); expect(effTheme({ glass: true, uiStyle: 'mono' }, 'dark')).toBeNull(); expect(effTheme(null, 'dark')).toBeNull();
  });
  const px = (...v) => new Uint8ClampedArray(v.flatMap((c) => [c, c, c, 255]));
  it('разброс: ровное — 0, чёрно-белое — пёстрое', () => {
    expect(lumSpread(px(100, 100, 100))).toBeCloseTo(0); expect(isBusy(lumSpread(px(0, 255, 0, 255)))).toBe(true); expect(isBusy(lumSpread(px(90, 100, 110)))).toBe(false); expect(isBusy(undefined)).toBe(false);
  });
  it('пёстрые: затемнение по умолчанию +10, своё значение не трогается', () => {
    expect(normGlass({}, true).dim).toBe(DIM_DEF + 10); expect(normGlass({ glassWallDim: 5 }, true).dim).toBe(5); expect(normGlass({}, false).dim).toBe(DIM_DEF);
  });
});
