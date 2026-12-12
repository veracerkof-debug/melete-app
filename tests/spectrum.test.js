import { describe, it, expect } from 'vitest';
import { analyzeSpectrum, compareSpectra, reportText, BANDS } from '../src/music/spectrum.js';

const sine = (f, sec = 6, sr = 22050, amp = 0.3) => { const x = new Float32Array(sec * sr); for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin(2 * Math.PI * f * i / sr); return x; };
const top = (r) => r.bands.reduce((a, b) => (b.share > a.share ? b : a)).id;

describe('анализ звука', () => {
  it('синус попадает в свою полосу', () => {
    expect(top(analyzeSpectrum(sine(100), 22050))).toBe('bass');
    expect(top(analyzeSpectrum(sine(1000), 22050))).toBe('mid');
    expect(top(analyzeSpectrum(sine(5000), 22050))).toBe('pres');
  });
  it('громкость и пик синуса', () => {
    const r = analyzeSpectrum(sine(440, 6, 22050, 0.5), 22050);
    expect(r.peakDb).toBeCloseTo(-6, 0);
    expect(r.rmsDb).toBeCloseTo(-9, 0);
    expect(r.bands).toHaveLength(BANDS.length);
    expect(r.centroid).toBeGreaterThan(400); expect(r.centroid).toBeLessThan(480);
  });
  it('тишина не ломает расчёт', () => {
    const r = analyzeSpectrum(new Float32Array(22050 * 3), 22050);
    expect(r.rmsDb).toBeLessThan(-100);
    r.bands.forEach((b) => expect(Number.isFinite(b.share)).toBe(true));
  });
  it('сравнение: тише в целом — разница по форме нулевая', () => {
    const a = analyzeSpectrum(sine(300, 6, 22050, 0.4), 22050), b = analyzeSpectrum(sine(300, 6, 22050, 0.1), 22050);
    const c = compareSpectra(a, b);
    expect(c.gainDb).toBeGreaterThan(10);
    c.bands.filter((x) => x.id === 'lowmid').forEach((x) => expect(Math.abs(x.diff)).toBeLessThan(1));
  });
  it('отчёт — текст с полосами', () => {
    const r = analyzeSpectrum(sine(200), 22050);
    const s = reportText(r, 'Пэд', compareSpectra(r, r), 'Образец');
    expect(s).toContain('Анализ звука: Пэд'); expect(s).toContain('Образец'); expect(s.split('\n').length).toBe(3 + BANDS.length);
  });
});
