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

import { strayCopies, junkCopies } from '../src/core/brokencopies.js';
describe('копии-двойники со счётчиком (02.12.2026)', () => {
  const rec = (id, name, size, extra = {}) => ({ id, name, blob: { size }, songs: [], ...extra });
  it('«Колокольчик — Бас (5).wav» рядом с настоящей дорожкой того же размера — двойник', () => {
    const recs = [rec('a', 'Колокольчик — Бас.wav', 300000, { stem: { src: 'x' } }), rec('b', 'Колокольчик — Бас (5).wav', 300000)];
    expect(strayCopies(recs).map((r) => r.id)).toEqual(['b']);
  });
  it('другой размер, привязка к песне или отсутствие оригинала — не двойник', () => {
    expect(strayCopies([rec('a', 'А.mp3', 100), rec('b', 'А (2).mp3', 200)])).toEqual([]);
    expect(strayCopies([rec('a', 'А.mp3', 100), rec('b', 'А (2).mp3', 100, { songs: ['s'] })])).toEqual([]);
    expect(strayCopies([rec('b', 'Б (2).mp3', 100)])).toEqual([]);
  });
  it('junkCopies не повторяет записи', () => {
    const recs = [rec('a', 'А.mp3', 786432 * 2), rec('b', 'А (2).mp3', 786432)];
    expect(junkCopies(recs).map((r) => r.id)).toEqual(['b']);
  });
});
