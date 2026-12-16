import { describe, it, expect } from 'vitest';
import { parseChord, keyProbsFromChords, keyProbsFromModel, keyProbsFromBass, fuseKeys } from '../src/music/keyfuse.js';

const seq = (names, d = 2, rep = 4) => { const out = []; let t = 0; for (let r = 0; r < rep; r++) for (const c of names) { out.push({ t, d, c }); t += d; } return out; };
const name = (k) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][k.pc] + (k.minor ? 'm' : '');

describe('тональность по нескольким признакам', () => {
  it('разбор аккорда', () => {
    expect(parseChord('E:min')).toMatchObject({ pc: 4, q: 'min' });
    expect(parseChord('Bb:maj7')).toMatchObject({ pc: 10, q: 'maj' });
    expect(parseChord('F#:dim')).toMatchObject({ pc: 6, q: 'dim' });
    expect(parseChord('N')).toBeNull();
  });
  it('Em C G D — ми минор, а не си минор и не соль мажор', () => {
    const k = fuseKeys([{ p: keyProbsFromChords(seq(['E:min', 'C:maj', 'G:maj', 'D:maj'])), w: 1 }]);
    expect(name(k)).toBe('Em');
  });
  it('Am F C G (начало на Am) — ля минор', () => { expect(name(fuseKeys([{ p: keyProbsFromChords(seq(['A:min', 'F:maj', 'C:maj', 'G:maj'])), w: 1 }]))).toBe('Am'); });
  it('C G Am F — до мажор', () => { expect(name(fuseKeys([{ p: keyProbsFromChords(seq(['C:maj', 'G:maj', 'A:min', 'F:maj'])), w: 1 }]))).toBe('C'); });
  it('модель ошиблась на квинту (Bm), аккорды и бас говорят Em — побеждает Em; запасной вариант есть', () => {
    const chords = seq(['E:min', 'C:maj', 'G:maj', 'D:maj']);
    const bass = new Array(12).fill(0.1); bass[4] = 1; bass[0] = 0.6; bass[7] = 0.6; bass[2] = 0.5;
    const k = fuseKeys([{ p: keyProbsFromModel({ pc: 11, minor: true, conf: 0.3 }), w: 1 }, { p: keyProbsFromChords(chords), w: 1.5 }, { p: keyProbsFromBass(bass), w: 0.7 }]);
    expect(name(k)).toBe('Em');
    expect(k.alt).toBeTruthy();
  });
  it('мало аккордов — признака нет', () => { expect(keyProbsFromChords([{ t: 0, d: 1, c: 'A:min' }])).toBeNull(); });
});
