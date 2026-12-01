import { describe, it, expect } from 'vitest';
import { brokenCopies, baseName, CUT_SIZE } from '../src/core/brokencopies.js';

const r = (id, name, size) => ({ id, name, blob: { size } });
describe('обрезанные копии', () => {
  it('имя без счётчиков', () => {
    expect(baseName('Song (13) (2).mp3')).toBe('Song.mp3');
    expect(baseName('Song (Live) (24).mp3')).toBe('Song (Live).mp3');
    expect(baseName('Song')).toBe('Song');
  });
  it('находит обрезок со счётчиком, обрезок рядом с полным и пустые; настоящие файлы не трогает', () => {
    const list = [r('full', 'Song', 9e6), r('cut1', 'Song (13)', CUT_SIZE), r('cut2', 'Song', CUT_SIZE), r('zero', 'Empty', 0), r('real', 'Other', 5e6), r('small', 'Jingle', CUT_SIZE)];
    expect(brokenCopies(list).map((x) => x.id).sort()).toEqual(['cut1', 'cut2', 'zero']);
  });
  it('дорожки не трогает', () => { expect(brokenCopies([{ id: 's', name: 'x (1)', stem: { src: 'a' }, blob: { size: CUT_SIZE } }])).toEqual([]); });
});
