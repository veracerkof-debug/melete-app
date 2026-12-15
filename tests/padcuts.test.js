import { describe, it, expect } from 'vitest';
import { qdB } from '../src/audio/drone.js';

// Срезы пэда «Низ» и «Верх» (15.12.2026): у lowpass/highpass Web Audio читает Q в дБ — ставим добротность через qdB,
// иначе у среза горб (было +1,6 дБ на 80…110 Гц у «Низа» и +3,5 дБ под «Верхом»). Замер — tools/pad-spectrum.mjs
// АЧХ звена второго порядка по формуле спецификации Web Audio: alpha = sin(w0) / (2 · 10^(Q/20))
const resp = (type, f0, Qdb, f, sr = 48000) => {
  const w = (2 * Math.PI * f0) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.pow(10, Qdb / 20));
  const [b0, b1, b2] = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
  const z = (2 * Math.PI * f) / sr, re = (a, b, c) => a + b * Math.cos(z) + c * Math.cos(2 * z), im = (b, c) => -(b * Math.sin(z) + c * Math.sin(2 * z));
  const nr = re(b0, b1, b2), ni = im(b1, b2), dr = re(1 + al, -2 * cs, 1 - al), di = im(-2 * cs, 1 - al);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
};
describe('срезы пэда без горбов', () => {
  it('qdB: добротность → дБ', () => {
    expect(qdB(1)).toBe(0);
    expect(qdB(Math.SQRT1_2)).toBeCloseTo(-3.01, 2);
  });
  it('«Низ» 70 Гц: выше среза нигде не поднимает, на срезе −3 дБ', () => {
    for (let f = 72; f < 2000; f *= 1.05) expect(resp('hp', 70, qdB(Math.SQRT1_2), f)).toBeLessThan(0.01);
    expect(resp('hp', 70, qdB(Math.SQRT1_2), 70)).toBeCloseTo(-3, 0);
  });
  it('«Верх» 7 кГц в два звена (Баттерворт 4-го порядка): ниже среза не поднимает, на срезе −3 дБ', () => {
    const both = (f) => resp('lp', 7000, qdB(0.5412), f) + resp('lp', 7000, qdB(1.3066), f);
    for (let f = 1000; f < 6900; f *= 1.05) expect(both(f)).toBeLessThan(0.05);
    expect(both(7000)).toBeCloseTo(-3, 0);
  });
});
