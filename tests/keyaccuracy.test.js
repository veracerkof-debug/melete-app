import { describe, it, expect } from 'vitest';
import { compareKeys, keyAccuracy } from '../src/music/keyaccuracy.js';

const k = (pc, minor = false) => ({ pc, minor });
describe('замер точности тональности (19.12.2026)', () => {
  it('точное совпадение, относительная, параллельная, квинта, чужая', () => {
    expect(compareKeys(k(9, true), k(9, true))).toBe('exact');
    expect(compareKeys(k(0), k(9, true))).toBe('relative'); // до мажор вместо ля минор
    expect(compareKeys(k(9, true), k(0))).toBe('relative'); // ля минор вместо до мажор
    expect(compareKeys(k(0, true), k(0))).toBe('parallel');
    expect(compareKeys(k(7), k(0))).toBe('fifth');
    expect(compareKeys(k(5), k(0))).toBe('fifth');
    expect(compareKeys(k(1), k(0))).toBe('other');
    expect(compareKeys(null, k(0))).toBeNull();
  });
  it('итог по списку: доля точных и список ошибок', () => {
    const r = keyAccuracy([{ name: 'a', auto: k(0), truth: k(0) }, { name: 'b', auto: k(7), truth: k(0) }, { name: 'c', auto: k(9, true), truth: k(9, true) }, { auto: null, truth: k(0) }]);
    expect(r.n).toBe(3); expect(r.exact).toBe(2); expect(r.fifth).toBe(1);
    expect(r.share).toBeCloseTo(2 / 3, 5);
    expect(r.bad).toHaveLength(1); expect(r.bad[0].name).toBe('b');
  });
  it('пусто — без деления на ноль', () => { expect(keyAccuracy([]).share).toBe(0); });
});
