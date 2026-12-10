import { describe, it, expect } from 'vitest';
import { chromaticPath, scalePath, midiAt, fingerOf, baseFret, viewOf, stepHeard, SCALE_COURSE, pathOf, noteName } from '../src/music/scaletrain.js';
import { hzOf } from '../src/music/chordtrain.js';

describe('хроматика с 5-го лада', () => {
  it('6-я струна: 5, 6, 7, 8; дальше 5-я и так до 1-й; вверх 24 ноты', () => {
    const p = chromaticPath({ dir: 'up' });
    expect(p.length).toBe(24);
    expect(p.slice(0, 8).map((x) => x.str + ':' + x.fret)).toEqual(['6:5', '6:6', '6:7', '6:8', '5:5', '5:6', '5:7', '5:8']);
    expect(p[23]).toMatchObject({ str: 1, fret: 8 });
    expect(p[0].midi).toBe(45); // A2 — 5-й лад 6-й струны
    p.forEach((x, i) => { if (i) expect(x.midi - p[i - 1].midi).toBeGreaterThanOrEqual(-4); });
  });
  it('вверх и вниз: нота на повороте одна; вниз — зеркально', () => {
    const ud = chromaticPath({ dir: 'updown' }), dn = chromaticPath({ dir: 'down' });
    expect(ud.length).toBe(24 + 23); expect(ud[23]).toMatchObject({ str: 1, fret: 8 }); expect(ud[24]).toMatchObject({ str: 1, fret: 7 }); expect(ud[46]).toMatchObject({ str: 6, fret: 5 });
    expect(dn[0]).toMatchObject({ str: 1, fret: 8 }); expect(dn[23]).toMatchObject({ str: 6, fret: 5 });
  });
  it('только 6-я и 5-я струны', () => { expect(chromaticPath({ from: 6, to: 5, dir: 'up' }).length).toBe(8); });
});

describe('мажор и минор в положении', () => {
  it('A минор: от A на 6-й струне (5 лад), только ноты гаммы, звуки растут', () => {
    const p = scalePath({ root: 9, type: 'minor', dir: 'up' });
    expect(p[0]).toMatchObject({ str: 6, fret: 5 });
    const set = new Set([9, 11, 0, 2, 4, 5, 7]);
    p.forEach((x, i) => { expect(set.has(x.midi % 12)).toBe(true); if (i) expect(x.midi).toBeGreaterThan(p[i - 1].midi); });
    expect(p.length).toBeGreaterThanOrEqual(8);
  });
  it('C мажор: тоника на 6-й струне — 8 лад; октава внутри окна', () => {
    const p = scalePath({ root: 0, type: 'major', dir: 'up' });
    expect(p[0]).toMatchObject({ str: 6, fret: 8 }); expect(p.some((x) => x.midi === p[0].midi + 12)).toBe(true);
  });
  it('вверх-вниз: на повороте одна нота; вниз зеркально', () => {
    const u = scalePath({ root: 7, type: 'major', dir: 'up' }), ud = scalePath({ root: 7, type: 'major', dir: 'updown' });
    expect(ud.length).toBe(u.length * 2 - 1); expect(ud[ud.length - 1].midi).toBe(u[0].midi);
  });
});

describe('вспомогательное', () => {
  it('палец и область грифа', () => {
    expect(fingerOf(5, 5)).toBe(1); expect(fingerOf(8, 5)).toBe(4); expect(fingerOf(0, 5)).toBe(0);
    const p = chromaticPath({ dir: 'up' }); expect(baseFret(p)).toBe(5); expect(viewOf(p)).toEqual([4, 9]);
    expect(midiAt(1, 0)).toBe(64); expect(midiAt(6, 0)).toBe(40); expect(noteName(61)).toBe('C♯');
  });
  it('нота слышна, если несколько кадров в пределах 40 центов', () => {
    const hz = hzOf(52);
    expect(stepHeard([0, hz, hz * 1.005, 0], 52)).toBe(true); expect(stepHeard([hz], 52)).toBe(false); expect(stepHeard([hz * 1.06, hz * 1.06], 52)).toBe(false);
  });
  it('уроки: у каждого есть путь, id уникальны', () => {
    const ids = new Set();
    SCALE_COURSE.forEach((c) => c.lessons.forEach((l) => { expect(ids.has(l.id)).toBe(false); ids.add(l.id); expect(pathOf(l).length).toBeGreaterThan(3); if (l.mode === 'metro') expect(l.bpm).toBeGreaterThan(0); }));
  });
});
