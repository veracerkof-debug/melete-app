// «Жидкое стекло»: чистые помощники (src/ui/glassutil.js) — фильтр записей наблюдателя, один вызов в кадр, кэш карт
import { describe, it, expect } from 'vitest';
import { isDecor, hitsSelector, relevantRecords, frameOnce, lruCache, frameLimit, deviceClass, weakReason, REF_STRENGTHS, normStrength, budgetFor, nextLevel, pickTargets, listLike, alphaOf, bezelFor, peakFor, foldAt, fresnelAt, bodyFor, milkFor, mapScale, lgKey } from '../src/ui/glassutil.js';

// Лёгкая подделка элемента: класс, потомки, matches по простым селекторам «.a,.b»
const el = (cls = '', kids = []) => {
  const has = (sel) => sel.split(',').some((s) => cls.split(/\s+/).includes(s.trim().replace(/^\./, '')));
  const n = { nodeType: 1, className: cls, kids, matches: has, querySelector: (sel) => { for (const k of kids) { if (k.matches(sel)) return k; const d = k.querySelector(sel); if (d) return d; } return null; } };
  return n;
};
const add = (...nodes) => ({ type: 'childList', target: el('x'), addedNodes: nodes, removedNodes: [] });
const rem = (...nodes) => ({ type: 'childList', target: el('x'), addedNodes: [], removedNodes: nodes });

describe('glassutil: служебные элементы', () => {
  it('isDecor узнаёт элементы самого стекла', () => {
    expect(isDecor(el('gl-glow on'))).toBe(true);
    expect(isDecor(el('a glpill'))).toBe(true);
    expect(isDecor(el('gl-lens gl-nofx'))).toBe(true);
    expect(isDecor(el('glow'))).toBe(false);
    expect(isDecor({ nodeType: 3 })).toBe(false);
    expect(isDecor(null)).toBe(false);
  });
  it('hitsSelector: сам, потомок, служебный — нет', () => {
    expect(hitsSelector(el('tabbar'), '.tabbar,.minibar')).toBe(true);
    expect(hitsSelector(el('wrap', [el('minibar')]), '.tabbar,.minibar')).toBe(true);
    expect(hitsSelector(el('wrap', [el('other')]), '.tabbar,.minibar')).toBe(false);
    expect(hitsSelector(el('gl-glow tabbar'), '.tabbar')).toBe(false);
    expect(hitsSelector({ nodeType: 3 }, '.tabbar')).toBe(false);
  });
});

describe('glassutil: relevantRecords', () => {
  const sel = '.tabbar,.minibar';
  it('вставка и удаление нужного — да', () => {
    expect(relevantRecords([add(el('minibar'))], { sel })).toBe(true);
    expect(relevantRecords([rem(el('tabbar'))], { sel })).toBe(true);
    expect(relevantRecords([add(el('page', [el('tabbar')]))], { sel })).toBe(true);
  });
  it('посторонняя вставка и вставка света (gl-glow) — нет', () => {
    expect(relevantRecords([add(el('row'), el('row'))], { sel })).toBe(false);
    expect(relevantRecords([add(el('gl-glow on')), rem(el('gl-glow'))], { sel })).toBe(false);
    expect(relevantRecords([add({ nodeType: 3 })], { sel })).toBe(false);
  });
  it('inside: перерисовка внутри нужного контейнера', () => {
    const rec = { type: 'childList', target: el('seg'), addedNodes: [el('b')], removedNodes: [] };
    expect(relevantRecords([rec], { inside: (t) => t.className === 'seg' })).toBe(true);
    expect(relevantRecords([rec], { inside: () => false })).toBe(false);
    // но пилюля сама внутри .seg — не повод
    expect(relevantRecords([{ ...rec, addedNodes: [el('glpill')] }], { inside: () => true })).toBe(false);
  });
  it('attr: записи об атрибутах по условию', () => {
    const rec = { type: 'attributes', attributeName: 'aria-pressed', target: el('b') };
    expect(relevantRecords([rec], { attr: (m) => m.attributeName === 'aria-pressed' })).toBe(true);
    expect(relevantRecords([rec], { attr: () => false })).toBe(false);
    expect(relevantRecords([rec], {})).toBe(false);
  });
  it('пустой список и смесь: достаточно одной нужной', () => {
    expect(relevantRecords([], { sel })).toBe(false);
    expect(relevantRecords([add(el('row')), add(el('minibar'))], { sel })).toBe(true);
  });
});

describe('glassutil: frameOnce', () => {
  const fake = () => { const q = []; let n = 0; return { raf: (f) => { q.push([++n, f]); return n; }, caf: (id) => { const i = q.findIndex((x) => x[0] === id); if (i >= 0) q.splice(i, 1); }, flush: () => { const c = q.splice(0); c.forEach(([, f]) => f(0)); }, q }; };
  it('много запросов — один вызов за кадр', () => {
    const f = fake(); let calls = 0;
    const d = frameOnce(() => { calls++; }, f.raf, f.caf);
    d.run(); d.run(); d.run();
    expect(d.pending).toBe(true); expect(f.q.length).toBe(1);
    f.flush(); expect(calls).toBe(1); expect(d.pending).toBe(false);
    d.run(); f.flush(); expect(calls).toBe(2);
  });
  it('cancel снимает ожидание; без raf — тишина', () => {
    const f = fake(); let calls = 0;
    const d = frameOnce(() => { calls++; }, f.raf, f.caf);
    d.run(); d.cancel(); f.flush(); expect(calls).toBe(0); expect(d.pending).toBe(false);
    const none = frameOnce(() => { calls++; }, null, null); none.run(); expect(none.pending).toBe(false);
  });
});

describe('glassutil: lruCache', () => {
  it('get освежает, trim убирает давних', () => {
    const c = lruCache(), dropped = [];
    c.set('a', 1); c.set('b', 2); c.set('c', 3);
    expect(c.get('a')).toBe(1); // a — самый свежий, давний теперь b
    const out = c.trim(2, () => false, (v) => dropped.push(v));
    expect(out).toEqual(['b']); expect(dropped).toEqual([2]); expect(c.size).toBe(2);
    expect(c.has('b')).toBe(false);
  });
  it('занятые не убираются, чистка идёт дальше; нет места — остаётся лишнее', () => {
    const c = lruCache();
    c.set('a', 1); c.set('b', 2); c.set('c', 3); c.set('d', 4);
    const out = c.trim(2, (v) => v === 1);
    expect(out).toEqual(['b', 'c']); expect([...c.values()]).toEqual([1, 4]);
    const e = lruCache(); e.set('x', 1); e.set('y', 2);
    expect(e.trim(0, () => true)).toEqual([]); expect(e.size).toBe(2);
  });
  it('clear освобождает всё', () => {
    const c = lruCache(), d = []; c.set('a', 1); c.set('b', 2); c.clear((v) => d.push(v));
    expect(d).toEqual([1, 2]); expect(c.size).toBe(0);
  });
});

describe('frameLimit', () => {
  it('120 Гц: порог 20 мс (≥ 50 кадров/с не считается лагом)', () => { expect(frameLimit(8.33)).toBe(20); });
  it('90 Гц: 1.6 × кадр', () => { expect(frameLimit(11.1)).toBe(20); });
  it('60 Гц и ниже: не меньше 24 мс, медленный экран не откатывает ложно', () => {
    expect(frameLimit(16.7)).toBe(26.72); expect(frameLimit(20)).toBe(32); expect(frameLimit(33.3)).toBeCloseTo(53.3, 1);
  });
  it('потолок на быстрых экранах — 24 мс', () => { expect(frameLimit(0.5)).toBe(20); expect(frameLimit(11.99)).toBeLessThanOrEqual(24); });
});

describe('преломление 2: класс устройства и бюджет', () => {
  it('weak: lite, память ≤ 2, ядер ≤ 2 (6 ГБ сообщаются как 4 — не weak, 4 ядра — не weak)', () => {
    expect(deviceClass({ lite: true, mem: 8, cores: 8 })).toBe('weak');
    expect(deviceClass({ mem: 2, cores: 8 })).toBe('weak');
    expect(deviceClass({ mem: 8, cores: 2 })).toBe('weak');
    expect(deviceClass({ mem: 4, cores: 8 })).toBe('high');
    expect(deviceClass({ mem: 4, cores: 4 })).toBe('normal');
    expect(weakReason({ mem: 8, cores: 8 })).toBe(''); expect(weakReason({ lite: true })).toMatch(/lite/); expect(weakReason({ mem: 1 })).toMatch(/память/);
  });
  it('normal и high', () => {
    expect(deviceClass({ mem: 4, cores: 6 })).toBe('normal');
    expect(deviceClass({ mem: 8, cores: 8 })).toBe('high');
    expect(deviceClass({ cores: 8 })).toBe('high'); // память не сообщается
    expect(deviceClass({})).toBe('normal'); // ничего не сообщается — не weak
  });
  it('бюджет: 3 крупных и 10 малых; weak и ступень 2 — ничего; ступень 1 — только крупные', () => {
    expect(budgetFor('normal')).toEqual({ big: 5, small: 10 });
    expect(budgetFor('high', 1)).toEqual({ big: 5, small: 0 });
    expect(budgetFor('normal', 2)).toEqual({ big: 0, small: 0 });
    expect(budgetFor('weak')).toEqual({ big: 0, small: 0 });
    expect(nextLevel(0)).toBe(1); expect(nextLevel(1)).toBe(2); expect(nextLevel(2)).toBe(2);
  });
  it('pickTargets: крупные по приоритету, малые ближе к центру, включённые держатся', () => {
    const items = [
      { id: 'a', big: true, order: 1, dist: 5 }, { id: 'b', big: true, order: 0, dist: 9 }, { id: 'c', big: true, order: 2, dist: 1 }, { id: 'd', big: true, order: 3, dist: 0 },
      { id: 's1', big: false, dist: 50 }, { id: 's2', big: false, dist: 10 }, { id: 's3', big: false, dist: 30, keep: true },
    ];
    expect(pickTargets(items, { big: 3, small: 2 })).toEqual(['b', 'a', 'c', 's3', 's2']);
    expect(pickTargets(items, { big: 0, small: 0 })).toEqual([]);
    expect(pickTargets(items, { big: 1, small: 0 })).toEqual(['b']);
  });
  it('listLike: строки списка не преломляем', () => { expect(listLike(5)).toBe(false); expect(listLike(9)).toBe(true); expect(listLike(30, 40)).toBe(false); });
  it('alphaOf: rgba, rgb, color(srgb … / a), transparent', () => {
    expect(alphaOf('rgba(0, 0, 0, 0.3)')).toBe(0.3); expect(alphaOf('rgb(1, 2, 3)')).toBe(1); expect(alphaOf('transparent')).toBe(0);
    expect(alphaOf('color(srgb 0.4 0.6 0.6 / 0.298)')).toBeCloseTo(0.298); expect(alphaOf('color(srgb 1 1 1 / 50%)')).toBe(0.5);
  });
  it('bezelFor / peakFor (лаборатория 02.12): strong — малые до 18, крупные до 26 (0.42 стороны), не больше половины стороны; soft — уже', () => {
    expect(bezelFor(44, 44, false)).toBe(18); expect(bezelFor(120, 120, false)).toBe(18); expect(bezelFor(24, 24, false)).toBe(10);
    expect(bezelFor(370, 52, true)).toBe(22); expect(bezelFor(350, 100, true)).toBe(26); expect(bezelFor(340, 180, true)).toBe(26);
    expect(bezelFor(24, 24, true)).toBeLessThanOrEqual(11);
    expect(bezelFor(370, 52, true, 'soft')).toBe(16); expect(bezelFor(340, 180, true, 'soft')).toBe(16); expect(bezelFor(44, 44, false, 'soft')).toBe(10);
    expect(peakFor(16, true)).toBeGreaterThan(peakFor(16, false));
    expect(peakFor(26, true, 'strong')).toBe(52); // A = 2.0 × фаска на strong
    expect(peakFor(16, true, 'strong')).toBeGreaterThan(2.5 * peakFor(16, true, 'soft'));
    expect(peakFor(16, true, 'normal')).toBeGreaterThan(peakFor(16, true, 'soft')); expect(peakFor(16, true, 'strong')).toBeGreaterThan(peakFor(16, true, 'normal'));
    expect(peakFor(20, true, 'strong')).toBeGreaterThan(20); // пик больше фаски: ход выборки у кромки не монотонен — «сгиб» как у Honor
  });
  it('профили лаборатории: сгиб (1−t)^γ, Френель (1−t)^2.6, линза тела 0.075 по силе, молочность, масштаб карт', () => {
    expect(foldAt(0, 2.2)).toBe(1); expect(foldAt(1, 2.2)).toBe(0); expect(foldAt(0.5, 2.2)).toBeCloseTo(Math.pow(0.5, 2.2));
    expect(foldAt(1.4, 2)).toBe(0);
    expect(fresnelAt(0)).toBe(1); expect(fresnelAt(0.5)).toBeCloseTo(Math.pow(0.5, 2.6)); expect(fresnelAt(0.2)).toBeGreaterThan(fresnelAt(0.6));
    expect(bodyFor(true, 'strong')).toBeCloseTo(0.075); expect(bodyFor(true, 'soft')).toBeLessThan(bodyFor(true, 'normal')); expect(bodyFor(true, 'normal')).toBeLessThan(bodyFor(true, 'strong'));
    expect(bodyFor(false, 'strong')).toBeLessThan(bodyFor(true, 'strong')); expect(bodyFor(true, 'strong', true)).toBeLessThan(bodyFor(true, 'strong', false));
    expect(milkFor(false)).toBeGreaterThanOrEqual(0.06); expect(milkFor(false)).toBeLessThanOrEqual(0.08); expect(milkFor(true)).toBeLessThan(milkFor(false));
    expect(mapScale(1)).toBe(1); expect(mapScale(2)).toBe(2); expect(mapScale(3)).toBe(2); expect(mapScale(1.5)).toBe(2);
  });
  it('сила: три ступени, неизвестное — strong; ключ фильтра различает силу', () => {
    expect(REF_STRENGTHS).toEqual(['soft', 'normal', 'strong']); expect(normStrength(undefined)).toBe('strong'); expect(normStrength('x')).toBe('strong'); expect(normStrength('soft')).toBe('soft');
    expect(lgKey(44, 44, 22, false, false, 'soft')).not.toBe(lgKey(44, 44, 22, false, false, 'strong'));
    expect(lgKey(44, 44, 22, false, false, 'strong', true)).not.toBe(lgKey(44, 44, 22, false, false, 'strong', false));
  });
  it('lgKey: одинаковые кнопки — один ключ, крупные и с аберрацией — разные', () => {
    expect(lgKey(44, 44, 22, false, false)).toBe(lgKey(44, 44, 22, false, false));
    expect(lgKey(44, 44, 22, false, false)).not.toBe(lgKey(44, 44, 22, true, false));
    expect(lgKey(370, 52, 26, true, true)).not.toBe(lgKey(370, 52, 26, true, false));
  });
});
