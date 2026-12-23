import { describe, it, expect } from 'vitest';
import { features, fillWindow, framesOf, hearNotes, soundCosts, BINS, WIN, MELS, OPEN } from '../src/music/tabsound.js';
import { half, zipEntries } from '../build/tabmodel/convert.mjs';

// Три затухающие ноты (ля, ми, ми) с обертонами; эталон — librosa 0.11 (cqt и melspectrogram, дБ от пика, 80 дБ)
const SR = 22050, x = new Float32Array(SR * 2);
[110, 164.81, 329.63].forEach((f, k) => { for (let h = 1; h < 7; h++) for (let n = 4410 * (k + 1); n < x.length; n++) { const t = (n - 4410 * (k + 1)) / SR; x[n] += (Math.exp(-3 * Math.sqrt(h) * t) * Math.sin(2 * Math.PI * f * h * t)) / h; } });

describe('признаки модели «струна и лад»', () => {
  const F = features(x), T = F.frames;
  it('как у librosa', () => {
    expect(T).toBe(87);
    for (const [c, b, t, v] of [[0, 99, 30, 0.89], [1, 63, 30, 0.89], [1, 84, 30, 0.93], [2, 63, 50, 0.5], [3, 30, 40, 0.3], [3, 63, 50, 0.82], [5, 20, 45, 0], [4, 100, 40, 0]]) expect(Math.abs(F.h[c][b * T + t] - v), c + ':' + b).toBeLessThan(0.06);
    for (const [b, t, v] of [[8, 30, 0.82], [12, 30, 0.894], [25, 45, 0.849], [60, 45, 0], [200, 60, 0]]) expect(Math.abs(F.mel[b * T + t] - v), 'мел ' + b).toBeLessThan(0.01);
  });
  it('окно кадра: середина — сам кадр, за краем записи — нули', () => {
    const H = new Float32Array(2 * 6 * BINS * WIN), M = new Float32Array(2 * MELS * WIN);
    fillWindow(F, 0, H, M, 1);
    const at = (c, b, i) => H[(6 + c) * BINS * WIN + b * WIN + i];
    expect(at(1, 63, 8)).toBe(0);
    expect(at(1, 63, 18)).toBe(F.h[1][63 * T + 9]);
    expect(M[MELS * WIN + 12 * WIN + 9]).toBe(F.mel[12 * T]);
    expect(H.subarray(0, 6 * BINS * WIN).every((v) => v === 0)).toBe(true);
  });
  it('тишина — нули, а не ошибки', () => { const S = features(new Float32Array(SR)); expect(S.h[0].every((v) => v === 0) && S.mel.every((v) => v === 0)).toBe(true); });
});

describe('ответ модели → струны', () => {
  it('доли струн, уверенность, высота вне грифа', () => {
    const P = new Float32Array(6 * 21); P[1 * 21 + 7] = 0.6; P[2 * 21 + 2] = 0.2; // ми малой октавы: 5-я струна, 7-й лад, или 4-я, 2-й
    const ns = [{ t: 0, d: 0.5, m: OPEN[1] + 7 }, { t: 0, d: 0.5, m: 30 }, { t: 0, d: 0.5, m: 41 }], h = hearNotes(ns, framesOf(ns, 50), () => P);
    expect(h[0]).toEqual({ z: 0.8, p: [0, 0.75, 0.25, 0, 0, 0] });
    expect(h[1]).toBe(null);
    expect(h[2].z).toBe(0);
    const c = soundCosts(h);
    expect(c[0][1]).toBeLessThan(c[0][2]);
    expect(c[0][2]).toBeLessThan(c[0][0]);
    expect(c.slice(1)).toEqual([null, null]);
  });
  it('кадр ноты — вскоре после удара и в пределах записи', () => { expect(framesOf([{ t: 1, d: 1 }, { t: 1, d: 0.03 }, { t: 99, d: 1 }], 87)).toEqual([46, 44, 86]); });
});

describe('перекладка весов модели', () => {
  it('половинная точность', () => { expect([0, 1, -2, 65504, 1e6, 2 ** -24, 0.1, 1 + 1 / 2048, 1 + 3 / 2048].map(half)).toEqual([0, 0x3c00, 0xc000, 0x7bff, 0x7c00, 1, 0x2e66, 0x3c00, 0x3c02]); });
  it('не zip — понятная ошибка', () => { expect(() => zipEntries(Buffer.alloc(100))).toThrow('не zip'); });
});
