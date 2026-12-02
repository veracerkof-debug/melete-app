// «Жидкое стекло»: чистые помощники (src/ui/glassutil.js) — фильтр записей наблюдателя, один вызов в кадр, кэш карт
import { describe, it, expect } from 'vitest';
import { isDecor, hitsSelector, relevantRecords, frameOnce, lruCache, frameLimit } from '../src/ui/glassutil.js';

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
  it('120 Гц: порог ≈ 13 мс', () => { expect(frameLimit(8.33)).toBeCloseTo(13.3, 1); });
  it('90 Гц: 1.6 × кадр', () => { expect(frameLimit(11.1)).toBeCloseTo(17.8, 1); });
  it('60 Гц и ниже: не меньше 24 мс, медленный экран не откатывает ложно', () => {
    expect(frameLimit(16.7)).toBe(26.72); expect(frameLimit(20)).toBe(32); expect(frameLimit(33.3)).toBeCloseTo(53.3, 1);
  });
  it('потолок на быстрых экранах — 24 мс', () => { expect(frameLimit(0.5)).toBe(12); expect(frameLimit(11.99)).toBeLessThanOrEqual(24); });
});
