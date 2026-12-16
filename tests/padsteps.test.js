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
  it('ступени меняют и громкость всего пэда: тихо −4 дБ, средне как есть, громко +2,5 дБ (15.12.2026)', () => {
    const d = base('warm'), dB = (x) => 20 * Math.log10(x);
    expect(dB(stepped(d, 0).stepG)).toBeCloseTo(-4, 5); expect(stepped(d, 1).stepG).toBeUndefined(); expect(dB(stepped(d, 2).stepG)).toBeCloseTo(2.5, 5);
    const m = dB(stepped(d, 1.5).stepG); expect(m).toBeGreaterThan(0); expect(m).toBeLessThan(2.5);
    expect(dB(padPeak(stepped(d, 2)) / padPeak(d))).toBeGreaterThan(2.5); // громко = +2,5 дБ и ещё ярче/полнее верх
  });
  it('громко со всеми слоями и шимером на максимуме всё ещё без перегруза (< 0 дБ)', () => {
    for (const s of Object.keys(SOUNDS)) for (const ch of Object.keys(CHORDS)) {
      const d = stepped({ ...base(s), chord: ch, shimmer: 1, layerVol: { 2: 1, 3: 1, 4: 1 } }, 2);
      expect(20 * Math.log10(padPeak(d)), s + ' ' + ch).toBeLessThan(0);
    }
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

// «Яркость» и пол фильтра голоса (15.12.2026): у тёплого и органа пол 700 Гц съедал всю ручку на средних и низких нотах
import { lpCut, AIR } from '../src/audio/airsound.js';
describe('пол фильтра голоса', () => {
  it('без lpFloor — как раньше: не ниже 700 Гц', () => {
    expect(lpCut(AIR.pglass, 100, 0.5)).toBe(700); expect(lpCut(AIR.pglass, 1000, 1)).toBeCloseTo(5500);
  });
  it('тёплый и орган: при яркости по умолчанию пол те же ~700 Гц, а ручка двигает его вместе со срезом', () => {
    for (const [k, b] of [['pwarm', 0.45 + 0.38 * 1.1], ['porgan', 0.45 + 0.45 * 1.1]]) {
      expect(Math.abs(lpCut(AIR[k], 110, b) - 700), k).toBeLessThan(10); // низкая нота — срез упирается в пол
      expect(lpCut(AIR[k], 110, 0.45), k).toBeLessThan(450); expect(lpCut(AIR[k], 110, 1.55), k).toBeGreaterThan(1100);
    }
  });
});
