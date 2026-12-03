// Мультитрек: бюджет памяти, слышимость, закон панорамы, план загрузки (src/audio/mtbudget.js)
import { describe, it, expect } from 'vitest';
import { partMB, budgetMB, isAudible, panGains, planMix, pickRelease, transientMB, HARD_MB, MIN_MB, priority } from '../src/audio/mtbudget.js';

const DUR = 330, SR = 48000; // 5,5 минуты
const mk = (n, over = {}) => Array.from({ length: n }, (_, i) => ({ key: 't' + i, dur: DUR, sr: SR, ch: 2, mono: false, prio: 0.5 + i * 0.01, audible: true, ...over }));

describe('размер дорожки в памяти', () => {
  it('стерео Int16 5,5 мин на 48 кГц — около 60 МБ, моно вдвое меньше, половинная частота ещё вдвое', () => {
    const full = partMB(DUR, SR, 'full'), mono = partMB(DUR, SR, 'mono'), half = partMB(DUR, SR, 'half');
    expect(full).toBeGreaterThan(55); expect(full).toBeLessThan(65);
    expect(mono).toBeCloseTo(full / 2, 5); expect(half).toBeCloseTo(full / 4, 5);
  });
  it('исходник моно: «полная» форма — один канал', () => {
    expect(partMB(DUR, SR, 'full', 1)).toBeCloseTo(partMB(DUR, SR, 'mono'), 5);
  });
  it('запас на раскодирование — float32 стерео', () => { expect(transientMB(DUR, SR)).toBeGreaterThan(120); });
});

describe('бюджет по памяти устройства', () => {
  it('40 % от памяти, но не выше жёсткого потолка и не ниже минимума', () => {
    expect(budgetMB({ deviceMemory: 8 })).toBe(HARD_MB);
    expect(budgetMB({ deviceMemory: 1 })).toBe(Math.round(1024 * 0.4));
    expect(budgetMB({ deviceMemory: 0.25 })).toBe(MIN_MB);
  });
  it('память неизвестна — осторожное значение, не потолок', () => {
    expect(budgetMB({})).toBeLessThanOrEqual(HARD_MB);
    expect(budgetMB({ deviceMemory: undefined })).toBe(budgetMB({}));
  });
  it('потолок и доля настраиваются', () => {
    expect(budgetMB({ deviceMemory: 8, hardMB: 1000 })).toBe(1000);
    expect(budgetMB({ deviceMemory: 4, frac: 0.25, hardMB: 5000 })).toBe(1024);
  });
});

describe('слышимость', () => {
  it('без solo слышны все, кроме выключенных', () => {
    expect(isAudible('a', { b: true }, new Set())).toBe(true);
    expect(isAudible('b', { b: true }, new Set())).toBe(false);
  });
  it('solo — только его члены; несколько solo разом', () => {
    const s = new Set(['a', 'c']);
    expect(isAudible('a', {}, s)).toBe(true); expect(isAudible('c', {}, s)).toBe(true); expect(isAudible('b', {}, s)).toBe(false);
  });
  it('выключенная дорожка молчит и при solo', () => { expect(isAudible('a', { a: true }, new Set(['a']))).toBe(false); });
  it('solo массивом', () => { expect(isAudible('a', {}, ['a'])).toBe(true); expect(isAudible('b', {}, ['a'])).toBe(false); });
});

describe('закон панорамы', () => {
  it('центр — обе стороны на громкость дорожки', () => { expect(panGains(0.8, 0)).toEqual([0.8, 0.8]); });
  it('край — противоположная сторона молчит, своя без усиления', () => {
    expect(panGains(1, -1)).toEqual([1, 0]); expect(panGains(1, 1)).toEqual([0, 1]);
  });
  it('середина пути слева — правая вдвое тише', () => { const [l, r] = panGains(1, -0.5); expect(l).toBe(1); expect(r).toBeCloseTo(0.5, 6); });
  it('усиления нет никогда; вне диапазона и мусор — безопасно', () => {
    for (const p of [-5, -1, -0.3, 0, 0.3, 1, 7, NaN, undefined]) { const [l, r] = panGains(1.5, p); expect(l).toBeLessThanOrEqual(1.5); expect(r).toBeLessThanOrEqual(1.5); expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeGreaterThanOrEqual(0); }
    expect(panGains(-1, 0)).toEqual([0, 0]);
  });
});

describe('план загрузки', () => {
  it('всё помещается — все в полном качестве', () => {
    const p = planMix({ tracks: mk(4), budgetMB: 600 });
    expect(p.full).toBe(4); expect(p.reduced).toBe(0); expect(p.skipped).toBe(0);
    expect(Object.values(p.forms).every((f) => f === 'full')).toBe(true);
  });
  it('16 дорожек по 5,5 мин не лезут стерео (≈ 1 ГБ) — план укладывается в бюджет, ничего не пропущено', () => {
    const budget = 473; // 600 минус запас на раскодирование
    const p = planMix({ tracks: mk(16), budgetMB: budget });
    expect(p.usedMB).toBeLessThanOrEqual(budget);
    expect(p.skipped).toBe(0); expect(p.reduced).toBeGreaterThan(0); expect(p.full).toBeLessThan(16);
  });
  it('сначала моно, и только потом половинная частота: хватает моно — половинных нет', () => {
    const p = planMix({ tracks: mk(10), budgetMB: 400 }); // 10 моно ≈ 316 МБ
    expect(Object.values(p.forms).filter((f) => f === 'half').length).toBe(0);
    expect(Object.values(p.forms).filter((f) => f === 'mono').length).toBeGreaterThan(0);
  });
  it('слабые понижаются первыми: громкая остаётся полной', () => {
    const t = mk(8).map((x, i) => ({ ...x, prio: i === 3 ? 5 : 0.1 })); // t3 — самая важная
    const p = planMix({ tracks: t, budgetMB: 300 });
    expect(p.forms.t3).toBe('full');
    expect(Object.values(p.forms).some((f) => f === 'mono' || f === 'half')).toBe(true);
  });
  it('30 дорожек: половинная частота у слабых, полная у сильных, всё в бюджете', () => {
    const t = mk(30).map((x, i) => ({ ...x, prio: i < 5 ? 3 : 0.2 }));
    const p = planMix({ tracks: t, budgetMB: 600 });
    expect(p.usedMB).toBeLessThanOrEqual(600);
    expect(p.skipped).toBe(0);
    expect(['full', 'mono']).toContain(p.forms.t0);
    expect(Object.values(p.forms).filter((f) => f === 'half').length).toBeGreaterThan(0);
  });
  it('крайний случай: даже в половинной частоте не лезет — самые слабые пропускаются, остальные играют', () => {
    const p = planMix({ tracks: mk(40), budgetMB: 100 });
    expect(p.skipped).toBeGreaterThan(0); expect(p.usedMB).toBeLessThanOrEqual(100);
    expect(p.skipped + p.full + p.reduced).toBe(40);
    const kept = Object.entries(p.forms).filter(([, f]) => f !== 'skip').map(([k]) => +k.slice(1));
    const dropped = Object.entries(p.forms).filter(([, f]) => f === 'skip').map(([k]) => +k.slice(1));
    expect(Math.min(...kept)).toBeGreaterThan(Math.max(...dropped) - 40); // сильные (больший prio — больший номер) остаются
    expect(kept).toContain(39);
  });
  it('неслышимые в память не идут и бюджет не едят', () => {
    const t = mk(16).map((x, i) => ({ ...x, audible: i < 3 }));
    const p = planMix({ tracks: t, budgetMB: 473 });
    expect(p.audible).toBe(3); expect(p.full).toBe(3);
    expect(p.forms.t10).toBeNull();
  });
  it('клик/гид (mono) и моно-исходник держатся моно и не считаются понижением', () => {
    const t = [...mk(2), { ...mk(1)[0], key: 'click', mono: true }, { ...mk(1)[0], key: 'm', ch: 1 }];
    const p = planMix({ tracks: t, budgetMB: 600 });
    expect(p.forms.click).toBe('mono'); expect(p.forms.m).toBe('mono');
    expect(p.full).toBe(4); expect(p.reduced).toBe(0);
    expect(p.usedMB).toBeCloseTo(2 * partMB(DUR, SR, 'full') + 2 * partMB(DUR, SR, 'mono'), 3);
  });
  it('уже стоящие в памяти дорожки не пересчитываются, их место занято', () => {
    const t = mk(6);
    const p = planMix({ tracks: t, budgetMB: 200, pinned: { t0: 'full', t1: 'full' } });
    expect(p.forms.t0).toBe('full'); expect(p.forms.t1).toBe('full');
    expect(p.usedMB).toBeLessThanOrEqual(200);
  });
  it('пустой список и нулевая длина не ломают', () => {
    expect(planMix({ tracks: [], budgetMB: 100 }).usedMB).toBe(0);
    expect(planMix({ tracks: mk(3, { dur: 0 }), budgetMB: 1 }).skipped).toBe(0);
  });
});

describe('что освободить', () => {
  it('сначала давно выключенные, пока не хватит места', () => {
    const held = [{ key: 'a', mb: 30, since: 300 }, { key: 'b', mb: 30, since: 100 }, { key: 'c', mb: 30, since: 200 }];
    expect(pickRelease(held, 50, 0)).toEqual(['b', 'c']);
    expect(pickRelease(held, 10, 20)).toEqual([]);
  });
  it('не хватило и после всех — отдаёт всё', () => { expect(pickRelease([{ key: 'a', mb: 5, since: 1 }], 100, 0)).toEqual(['a']); });
});

describe('приоритет', () => {
  it('громче и сильнее — важнее; неизвестный уровень — середина', () => {
    expect(priority(0.4, 1)).toBeGreaterThan(priority(0.1, 1));
    expect(priority(0.4, 1)).toBeGreaterThan(priority(0.4, 0.3));
    expect(priority(undefined, 1)).toBe(0.5);
    expect(priority(0.3, 0)).toBeGreaterThan(0);
  });
});
