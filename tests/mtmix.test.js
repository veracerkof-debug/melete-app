// Вид мультитрека (src/modules/audio/mtmix.js): чистая логика — наборы по классам, solo, панорама, мини-уровень
import { describe, it, expect } from 'vitest';
import { PRESETS, applyPreset, audibleGains, audibleClasses, normPan, soloToggle, soloOnly, miniPeaks, volFromDrag, clsOf, isMtSet } from '../src/modules/audio/mtmix.js';

const rows = [
  { part: 'mt-drums', cls: 'drums' }, { part: 'mt-bass', cls: 'bass' }, { part: 'mt-eg1', cls: 'guitar' }, { part: 'mt-eg2', cls: 'guitar' },
  { part: 'mt-ag', cls: 'guitar' }, { part: 'mt-lead', cls: 'vocals' }, { part: 'mt-click', cls: 'click' }, { part: 'mt-guide', cls: 'guide' }, { part: 'mt-keys', cls: 'keys' },
];
const P = (id) => PRESETS.find((p) => p.id === id);
const on = (o) => Object.keys(o).filter((k) => o[k] > 0);

describe('наборы дорожек по классам', () => {
  it('«Все» включает всё, выключенное возвращает на 100 %', () => {
    const o = applyPreset(rows, { 'mt-bass': 0, 'mt-keys': 0.5 }, P('all'));
    expect(on(o)).toHaveLength(rows.length);
    expect(o['mt-bass']).toBe(1);
    expect(o['mt-keys']).toBe(0.5); // прежняя громкость слышимой дорожки сохраняется
  });
  it('«Без гитар» — все гитары (по cls, не по имени) в ноль, остальное слышно', () => {
    const o = applyPreset(rows, {}, P('noGtr'));
    expect(o['mt-eg1']).toBe(0); expect(o['mt-eg2']).toBe(0); expect(o['mt-ag']).toBe(0);
    expect(o['mt-drums']).toBe(1); expect(on(o)).toHaveLength(rows.length - 3);
  });
  it('«Без вокала»', () => { const o = applyPreset(rows, {}, P('noVox')); expect(o['mt-lead']).toBe(0); expect(on(o)).toHaveLength(rows.length - 1); });
  it('«Клик и гид» и «Ритм»', () => {
    expect(on(applyPreset(rows, {}, P('clickGuide'))).sort()).toEqual(['mt-click', 'mt-guide']);
    expect(on(applyPreset(rows, {}, P('rhythm'))).sort()).toEqual(['mt-bass', 'mt-click', 'mt-drums']);
  });
  it('выключенная ранее дорожка возвращается с запомненной громкостью', () => {
    const o = applyPreset(rows, { 'mt-click': 0 }, P('clickGuide'), { 'mt-click': 0.7 });
    expect(o['mt-click']).toBe(0.7);
  });
  it('свой набор — по классам', () => { const o = applyPreset(rows, {}, { n: 'x', on: ['vocals', 'keys'] }); expect(on(o).sort()).toEqual(['mt-keys', 'mt-lead']); });
  it('слышимые классы для «+ свой»', () => {
    expect(audibleClasses(rows, { 'mt-drums': 0, 'mt-bass': 0 })).not.toContain('drums');
    expect(audibleClasses(rows, {}, ['mt-lead'])).toEqual(['vocals']);
  });
});

describe('solo и слышимость', () => {
  it('без solo — громкости как есть, общая громкость — множитель', () => {
    const g = audibleGains(rows, { 'mt-bass': 0.5 }, [], 0.8);
    expect(g['mt-bass']).toBe(0.4); expect(g['mt-drums']).toBe(0.8);
  });
  it('solo оставляет только свои дорожки; выключенная остаётся выключенной', () => {
    const g = audibleGains(rows, { 'mt-bass': 0 }, ['mt-bass', 'mt-drums']);
    expect(g['mt-bass']).toBe(0); expect(g['mt-drums']).toBe(1); expect(g['mt-lead']).toBe(0);
  });
  it('S — переключатель, удержание названия — «только эта»', () => {
    expect(soloToggle([], 'a')).toEqual(['a']); expect(soloToggle(['a', 'b'], 'a')).toEqual(['b']);
    expect(soloOnly(['a', 'b'], 'a')).toEqual(['a']); expect(soloOnly(['a'], 'a')).toEqual([]);
  });
  it('громкость не выходит за потолок', () => { expect(audibleGains(rows, { 'mt-bass': 1.5 }, [], 1.5)['mt-bass']).toBeLessThanOrEqual(2.25); });
});

describe('панорама, уровень, жест', () => {
  it('панорама: границы, округление, центр прилипает', () => {
    expect(normPan(2)).toBe(1); expect(normPan(-9)).toBe(-1); expect(normPan(0.03)).toBe(0); expect(normPan(-0.034)).toBe(0);
    expect(normPan(0.456)).toBe(0.46); expect(normPan('x')).toBe(0); expect(normPan(NaN)).toBe(0);
  });
  it('мини-уровень: столько столбиков, сколько просили; пусто — пусто', () => {
    const pk = Array.from({ length: 600 }, (_, i) => (i === 300 ? 1 : 0.1));
    const m = miniPeaks(pk, 22);
    expect(m).toHaveLength(22); expect(Math.max(...m)).toBe(1); expect(miniPeaks([], 22)).toEqual([]); expect(miniPeaks(null)).toEqual([]);
    expect(miniPeaks([0.5], 4)).toHaveLength(4);
  });
  it('смахивание вверх — громче, вниз — тише, в пределах 0…1,5', () => {
    expect(volFromDrag(1, -75)).toBeGreaterThan(1); expect(volFromDrag(1, 75)).toBeLessThan(1);
    expect(volFromDrag(1, -1000)).toBe(1.5); expect(volFromDrag(1, 1000)).toBe(0);
  });
  it('класс дорожки: известные и синонимы, иначе «другое»', () => {
    expect(clsOf({ stem: { cls: 'keys' } })).toBe('keys'); expect(clsOf({ stem: { cls: 'piano' } })).toBe('keys'); expect(clsOf({ stem: { cls: '??' } })).toBe('other'); expect(clsOf({})).toBe('other');
  });
  it('набор — только если все дорожки mode mt', () => {
    expect(isMtSet([{ stem: { mode: 'mt' } }])).toBe(true); expect(isMtSet([{ stem: { mode: '4' } }])).toBe(false); expect(isMtSet([])).toBe(false);
  });
});
