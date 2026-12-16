// «Жидкое стекло»: чистые помощники (src/ui/glassutil.js) — фильтр записей наблюдателя, один вызов в кадр, кэш карт
import { describe, it, expect } from 'vitest';
import { isDecor, hitsSelector, relevantRecords, frameOnce, lruCache, frameLimit, deviceClass, weakReason, REF_STRENGTHS, normStrength, budgetFor, nextLevel, pickTargets, listLike, alphaOf, bezelFor, peakFor, foldAt, fresnelAt, bodyFor, milkFor, mapScale, lgKey, MAP_VER, mapStep, mapDim, mapRadius, mapKey, mapKeyVer, storePlan, isStillChain, GUARD, guardReady, judgeWindow, guardStep, retryDue } from '../src/ui/glassutil.js';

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
    expect(REF_STRENGTHS).toEqual(['soft', 'normal', 'strong']); expect(normStrength(undefined)).toBe('normal'); expect(normStrength('x')).toBe('normal'); expect(normStrength('soft')).toBe('soft');
    expect(lgKey(44, 44, 22, false, false, 'soft')).not.toBe(lgKey(44, 44, 22, false, false, 'strong'));
    expect(lgKey(44, 44, 22, false, false, 'strong', true)).not.toBe(lgKey(44, 44, 22, false, false, 'strong', false));
  });
  it('lgKey: одинаковые кнопки — один ключ, крупные и с аберрацией — разные', () => {
    expect(lgKey(44, 44, 22, false, false)).toBe(lgKey(44, 44, 22, false, false));
    expect(lgKey(44, 44, 22, false, false)).not.toBe(lgKey(44, 44, 22, true, false));
    expect(lgKey(370, 52, 26, true, true)).not.toBe(lgKey(370, 52, 26, true, false));
  });
});

describe('Преломление 5: карты без заморозки, кэш, умный откат (02.12.2026, журнал Honor)', () => {
  it('округление карт: шаг 4 / 8 / 16 по размеру; близкие размеры карточек делят одну карту', () => {
    expect(mapStep(60)).toBe(4); expect(mapStep(150)).toBe(8); expect(mapStep(300)).toBe(16);
    expect(mapDim(44)).toBe(44); expect(mapDim(150)).toBe(152); expect(mapDim(388)).toBe(384); expect(mapDim(284)).toBe(288);
    expect(mapDim(380)).toBe(mapDim(388)); expect(mapDim(392)).toBe(mapDim(396)); expect(mapDim(2)).toBe(8);
    // растяжение карты в фильтре ≤ половины шага (≤ 8 px на 16-пиксельном шаге — до ~4 % у крупных)
    for (let v = 40; v < 700; v++) expect(Math.abs(mapDim(v) - v)).toBeLessThanOrEqual(mapStep(v) / 2 + 1e-9);
  });
  it('радиус карты: шаг 4 (малые) и 8 (≥ 32), не больше половины меньшей стороны', () => {
    expect(mapRadius(22, 44, 44)).toBe(22); expect(mapRadius(26, 380, 280)).toBe(28); expect(mapRadius(40, 380, 280)).toBe(40); expect(mapRadius(44, 380, 280)).toBe(48);
    expect(mapRadius(60, 100, 40)).toBe(20); expect(mapRadius(0, 100, 40)).toBe(0);
  });
  it('масштаб карты: крупные (> 60 000 px²) — 1× даже на плотном экране; малые и средние — 2×', () => {
    expect(mapScale(2.75, 388 * 284)).toBe(1); expect(mapScale(2.75, 368 * 120)).toBe(2); expect(mapScale(2.75, 60000)).toBe(2); expect(mapScale(2.75, 60001)).toBe(1); expect(mapScale(1, 100)).toBe(1);
  });
  it('ключ карты содержит версию алгоритма, размер, радиус, силу, матовость и масштаб — и не зависит от аберрации', () => {
    const k = mapKey(384, 288, 28, true, 'strong', false, 1);
    expect(k.startsWith('v' + MAP_VER + ':')).toBe(true); expect(mapKeyVer(k)).toBe(MAP_VER);
    expect(mapKey(384, 288, 28, true, 'soft', false, 1)).not.toBe(k); expect(mapKey(384, 288, 28, true, 'strong', true, 1)).not.toBe(k);
    expect(mapKey(384, 288, 28, true, 'strong', false, 2)).not.toBe(k); expect(mapKey(384, 288, 28, false, 'strong', false, 1)).not.toBe(k);
    expect(mapKeyVer('lg-44x44')).toBe(0); expect(mapKeyVer('v4:1x1')).toBe(4);
  });
  it('кэш на диске: старые версии — на удаление первыми, потом давние сверх 12 МБ', () => {
    const cur = (n) => mapKey(n, n, 8, false, 'strong', false, 2), M = 1024 * 1024;
    const e = [{ k: 'v4:old', bytes: 1, t: 999 }, { k: cur(40), bytes: 5 * M, t: 10 }, { k: cur(44), bytes: 5 * M, t: 30 }, { k: cur(48), bytes: 5 * M, t: 20 }];
    const drop = storePlan(e, 12 * M);
    expect(drop).toContain('v4:old'); expect(drop).toContain(cur(40)); expect(drop).not.toContain(cur(44)); expect(drop).not.toContain(cur(48));
    expect(storePlan([], 12 * M)).toEqual([]); expect(storePlan([{ k: cur(40), bytes: M, t: 1 }], 12 * M)).toEqual([]);
  });
  it('измерение кадров начинается только в покое: ≥ 6 с, после касания (или ≥ 15 с), карты не строятся и ≥ 1.5 с после, стекло уже показано', () => {
    const ok = { age: 8000, touched: true, building: false, sinceBuild: 2000, active: 3 };
    expect(guardReady(ok)).toBe(true);
    expect(guardReady({ ...ok, age: 5000 })).toBe(false); expect(guardReady({ ...ok, touched: false })).toBe(false); expect(guardReady({ ...ok, touched: false, age: 15000 })).toBe(true);
    expect(guardReady({ ...ok, building: true })).toBe(false); expect(guardReady({ ...ok, sinceBuild: 1000 })).toBe(false); expect(guardReady({ ...ok, sinceBuild: Infinity })).toBe(true);
    expect(guardReady({ ...ok, active: 0 })).toBe(false);
  });
  const fr = (n, v) => Array(n).fill(v);
  it('окно: кадры > 250 мс — аномалии и в медиану не входят; ≥ 3 аномалий — «не стекло» (defer)', () => {
    const good = fr(60, 16.7), bad = [...fr(12, 16.7), ...fr(48, 60)]; // быстрые кадры задают частоту экрана (60 Гц)
    expect(judgeWindow(good).kind).toBe('ok'); expect(judgeWindow(bad).kind).toBe('bad');
    const w = judgeWindow([...good, 400, 900]); expect(w.kind).toBe('ok'); expect(w.anom).toBe(2); expect(w.med).toBeCloseTo(16.7);
    expect(judgeWindow([...bad, 400, 900, 300]).kind).toBe('defer'); // даже при плохой медиане: это нагрузка приложения
    expect(judgeWindow(fr(10, 16.7)).kind).toBe('few');
    expect(judgeWindow([...fr(8, 16.7), ...fr(40, 130)]).kind).toBe('bad'); // журнал Honor: 117–134 мс без аномалий — всё ещё плохо (но только два окна подряд)
  });
  it('вердикт «плохо» — только при двух плохих окнах подряд; хорошее обнуляет, defer и few не считаются', () => {
    let st = guardStep(0, 'bad'); expect(st).toEqual({ badRun: 1, action: 'again' });
    expect(guardStep(1, 'bad')).toEqual({ badRun: 0, action: 'fail' });
    expect(guardStep(1, 'ok')).toEqual({ badRun: 0, action: 'pass' });
    expect(guardStep(1, 'defer')).toEqual({ badRun: 0, action: 'defer' });
    expect(guardStep(1, 'few')).toEqual({ badRun: 1, action: 'redo' });
    expect(GUARD.deferMs).toBe(30000); expect(GUARD.win).toBe(3000);
  });
  it('повтор после отката: один раз, не раньше чем через 2.5 мин и пока 20 с нет касаний', () => {
    const b = { failedAt: 0, now: 160000, lastInput: 100000, retried: false };
    expect(retryDue(b)).toBe(true);
    expect(retryDue({ ...b, now: 100000 })).toBe(false); expect(retryDue({ ...b, lastInput: 150000 })).toBe(false); expect(retryDue({ ...b, retried: true })).toBe(false);
    expect(retryDue({ ...b, now: 150000, lastInput: 0 })).toBe(true);
  });
});


describe('Стекло 8: неподвижный элемент', () => {
  const n = (pos = 'static', ov = 'visible') => ({ pos, ov });
  it('fixed без прокручиваемого предка между собой и окном — неподвижный', () => {
    expect(isStillChain([n('fixed'), n(), n()])).toBe(true);
    expect(isStillChain([n(), n('fixed'), n('static', 'auto')])).toBe(true); // прокрутка выше fixed на него не действует
  });
  it('внутри прокручиваемого — движется, даже в fixed-шторке', () => {
    expect(isStillChain([n(), n('static', 'auto'), n('fixed')])).toBe(false);
    expect(isStillChain([n('static', 'scroll'), n('fixed')])).toBe(true); // сам элемент прокручивает содержимое, но не едет
  });
  it('обычный поток — движется; sticky — только без прокручиваемого предка', () => {
    expect(isStillChain([n(), n(), n()])).toBe(false);
    expect(isStillChain([n('sticky'), n()])).toBe(true);
    expect(isStillChain([n('sticky'), n('static', 'auto')])).toBe(false);
    expect(isStillChain([])).toBe(false);
  });
});
