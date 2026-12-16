import { describe, it, expect } from 'vitest';
import { rankKeys } from '../src/music/transpose.js';

// Правило автоподстройки аккордов под указанную тональность (modules/notes: autoOf): сдвиг — только при явном несоответствии
const decide = (chords, pc, minor) => {
  const rk = rankKeys(chords), best = rk[0], g = rk.find((x) => x.pc === pc && x.minor === minor);
  return !(!best || !g || g.fit / g.n > 0.5 || best.fit / best.n < 0.9 || best.minor !== minor || best.pc === pc);
};
describe('автоподстройка тональности', () => {
  it('аккорды в G, указана G — сдвига нет', () => expect(decide(['G', 'Em', 'C', 'D'], 7, false)).toBe(false));
  it('C G Am F при указанной G — не трогаем (F как VII ступень бывает в G)', () => expect(decide(['C', 'G', 'Am', 'F'], 7, false)).toBe(false));
  it('аккорды в E, указана G — сдвиг', () => expect(decide(['E', 'B', 'C#m', 'A'], 7, false)).toBe(true));
});
