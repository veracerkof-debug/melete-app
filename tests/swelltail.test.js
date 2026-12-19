import { describe, it, expect } from 'vitest';
import { swellTail, TAIL_SEC, tailFeedback } from '../src/audio/drone.js';

describe('хвост «вдоха» (19.12.2026)', () => {
  it('значение по умолчанию — зал (0); мусор не ломает', () => {
    expect(swellTail({})).toBe(0);
    expect(swellTail({ swellTail: 1 })).toBe(1);
    expect(swellTail({ swellTail: 2 })).toBe(2);
    expect(swellTail({ swellTail: 7 })).toBe(0);
    expect(swellTail(null)).toBe(0);
  });
  it('обратная связь: затухание на −60 дБ ровно за заданное время и не уходит в самовозбуждение', () => {
    for (const sec of [TAIL_SEC[1], TAIL_SEC[2]]) {
      const g = tailFeedback(sec), loops = sec / 0.46;
      expect(g).toBeLessThan(0.97);
      expect(20 * Math.log10(Math.pow(g, loops))).toBeCloseTo(-60, 0);
    }
    expect(tailFeedback(100000)).toBeLessThanOrEqual(0.97);
  });
});

import { mainK } from '../src/audio/drone.js';
describe('подмешивание второго тембра (19.12.2026)', () => {
  it('без второго тембра основной не меняется; с ним — слева как было, справа уходит', () => {
    expect(mainK({ sound: 'warm', s2vol: 0.9 })).toBe(1);
    const d = (v) => ({ sound: 'warm', s2: 'glass', s2vol: v });
    expect(mainK(d(0))).toBe(1);
    expect(mainK(d(0.5))).toBe(1);
    expect(mainK(d(0.75))).toBeCloseTo(0.5, 5);
    expect(mainK(d(1))).toBe(0);
  });
});
