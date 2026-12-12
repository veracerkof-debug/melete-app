import { describe, it, expect } from 'vitest';
import { normalizeDrone, stepped, padPeak, SOUNDS, CHORDS } from '../src/audio/drone.js';

// Ступени пэда (11.12.2026, по курсу Upperroom: динамика ступенями): тихо — средне — громко
describe('ступени пэда', () => {
  const base = (s) => normalizeDrone({ sound: s, pc: 9, layers: { 2: true, 3: true, 4: true } });
  it('по умолчанию «средне» и ничего не меняется; мусор → средне', () => {
    expect(base('warm').lvl).toBe(1);
    expect(normalizeDrone({ lvl: 'x', layers: {} }).lvl).toBe(1);
    expect(normalizeDrone({ lvl: null, layers: {} }).lvl).toBe(1);
    expect(normalizeDrone({ lvl: 9, layers: {} }).lvl).toBe(2);
    expect(normalizeDrone({ lvl: -3, layers: {} }).lvl).toBe(0);
    const d = base('warm');
    expect(stepped(d, 1)).toBe(d);
  });
  it('тихо темнее и без верхнего слоя, громко ярче; значения в пределах 0…1; исходный объект не меняется', () => {
    for (const s of Object.keys(SOUNDS)) {
      const d = base(s), q = stepped(d, 0), l = stepped(d, 2), snap = JSON.stringify(d);
      expect(q.bright).toBeLessThan(d.bright); expect(l.bright).toBeGreaterThan(d.bright);
      expect(q.layerVol[4]).toBeLessThan(d.layerVol[4]); expect(q.layerVol[2]).toBe(d.layerVol[2]);
      expect(q.shimmer).toBeLessThanOrEqual(d.shimmer); expect(l.shimmer).toBeGreaterThanOrEqual(d.shimmer);
      for (const x of [q, l]) { expect(x.bright).toBeGreaterThanOrEqual(0); expect(x.bright).toBeLessThanOrEqual(1); expect(x.layerVol[4]).toBeLessThanOrEqual(1); expect(x.shimmer).toBeLessThanOrEqual(1); }
      expect(JSON.stringify(d)).toBe(snap);
    }
  });
  it('переход плавный: между ступенями значения лежат между краями', () => {
    const d = base('glass'), a = stepped(d, 0).bright, b = stepped(d, 1).bright, m = stepped(d, 0.5).bright;
    expect(m).toBeGreaterThan(a); expect(m).toBeLessThan(b);
    expect(stepped(d, NaN)).toBe(d);
  });
  it('на самой громкой ступени пик пэда не перегружает (< 0 дБ)', () => {
    for (const s of Object.keys(SOUNDS)) for (const ch of Object.keys(CHORDS)) {
      const d = stepped({ ...base(s), chord: ch }, 2);
      expect(20 * Math.log10(padPeak(d)), s + ' ' + ch).toBeLessThan(0);
    }
  });
});

// Приёмы Upperroom: второй тембр, вдох, мягкий переход
import { s2Of, s2volOf, swellSec, isFar } from '../src/audio/drone.js';
describe('приёмы Upperroom', () => {
  it('второй тембр: по умолчанию нет; совпадающий с основным или неизвестный — нет', () => {
    expect(s2Of({ sound: 'warm' })).toBe('');
    expect(s2Of({ sound: 'warm', s2: 'warm' })).toBe('');
    expect(s2Of({ sound: 'warm', s2: 'xxx' })).toBe('');
    expect(s2Of({ sound: 'warm', s2: 'glass' })).toBe('glass');
    expect(s2volOf({})).toBe(0.5); expect(s2volOf({ s2vol: 2 })).toBe(0.5); expect(s2volOf({ s2vol: 0.2 })).toBe(0.2);
  });
  it('второй тембр с любым основным и максимумом громкости не перегружает (< 0 дБ)', () => {
    for (const s of Object.keys(SOUNDS)) for (const s2 of Object.keys(SOUNDS)) {
      if (s === s2) continue;
      const d = { ...normalizeDrone({ sound: s, pc: 9, layers: { 2: true, 3: true, 4: true } }), s2, s2vol: 1, shimmer: 1, layerVol: { 2: 1, 3: 1, 4: 1 } };
      expect(20 * Math.log10(padPeak(d)), s + '+' + s2).toBeLessThan(0);
    }
  });
  it('второй тембр при умолчаниях добавляет не больше 3 дБ к пику', () => {
    const b = normalizeDrone({ sound: 'warm', pc: 9, layers: { 2: true, 3: true, 4: true } });
    expect(20 * Math.log10(padPeak({ ...b, s2: 'glass' }) / padPeak(b))).toBeLessThan(3);
  });
  it('длина вдоха по темпу: 4 доли при 60 — 4 с; 8 при 120 — 4 с; без темпа — 84; в пределах 1,5…12 с', () => {
    expect(swellSec({ swellLen: 4 }, 60)).toBeCloseTo(4); expect(swellSec({ swellLen: 8 }, 120)).toBeCloseTo(4);
    expect(swellSec({}, 0)).toBeCloseTo((4 * 60) / 84); expect(swellSec({ swellLen: 8 }, 40)).toBeCloseTo(12); expect(swellSec({ swellLen: 4 }, 200)).toBeCloseTo(1.5);
  });
  it('далёкая тональность — не кварта, не квинта, не та же', () => {
    expect(isFar(7, 2)).toBe(false); expect(isFar(2, 9)).toBe(false); expect(isFar(4, 2)).toBe(true); expect(isFar(0, 6)).toBe(true); expect(isFar(3, 3)).toBe(false);
  });
});
