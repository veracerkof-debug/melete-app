import { describe, it, expect } from 'vitest';
import { FINGERS, ALL, fingerRows, mutedStrings, openStrings, midisOf, idOf } from '../src/modules/theory/begchords.js';
import { shapeFor } from '../src/music/chordtrain.js';

describe('библиотека аккордов новичка (19.12.2026)', () => {
  it('у каждого аккорда есть схема и пальцы, пальцы стоят только там, где зажим', () => {
    for (const n of ALL) {
      const f = shapeFor(n), fg = FINGERS[n];
      expect(f, n).toBeTruthy(); expect(fg, n).toBeTruthy();
      f.forEach((x, i) => { if (x > 0) expect(fg[i], n + ' струна ' + (6 - i)).toBeGreaterThan(0); else expect(fg[i], n + ' струна ' + (6 - i)).toBe(0); });
      expect(Math.max(...fg), n).toBeLessThanOrEqual(4);
    }
  });
  it('Am: три пальца по порядку; открытые и глушимые струны', () => {
    expect(fingerRows('Am')).toEqual([{ finger: 1, string: 2, fret: 1 }, { finger: 2, string: 4, fret: 2 }, { finger: 3, string: 3, fret: 2 }]);
    expect(mutedStrings('Am')).toEqual([6]);
    expect(openStrings('Am')).toEqual([5, 1]);
  });
  it('F: указательный — баррэ на 1-м ладу по струнам 6, 2 и 1... одним пальцем', () => {
    const b = fingerRows('F').find((r) => r.finger === 1);
    expect(b.barre).toBe(true); expect(b.fret).toBe(1);
  });
  it('ноты для звука: без глушимых струн; ключи перевода без дефиса', () => {
    expect(midisOf('Am')).toHaveLength(5);
    expect(midisOf('D')).toHaveLength(4);
    expect(idOf('F-mini')).toBe('F_mini');
  });
});
