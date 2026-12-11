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
