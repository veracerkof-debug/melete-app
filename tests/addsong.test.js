// «Блокнот → Песня» (макет 13.12.2026): подсказки, поиск, тональность и сдвиг, ручная песня, строка вставки
import { describe, it, expect } from 'vitest';
import { keyStr, keyOf, shiftOf, shiftText, searchSongs, nearestSet, suggestions, bpmOf, manualSong, songLine, DAY } from '../src/music/addsong.js';
import { refsOf } from '../src/music/notebook.js';

const songs = [
  { id: 'a', title: 'Amazing Grace', artist: 'Newton', key: 'G' },
  { id: 'b', title: 'Ёлочка', artist: '', key: 'Am' },
  { id: 'c', title: 'Blackbird', artist: 'Beatles', key: null },
  { id: 'd', title: 'Graceland', artist: 'Paul Simon', key: 'E' },
];

describe('тональность', () => {
  it('строка тем же написанием, что у песни', () => {
    expect(keyStr(6, false)).toBe('F♯');
    expect(keyStr(1, true)).toBe('C♯m');
    expect(keyStr(10, false)).toBe('B♭');
    expect(keyStr(-1, false)).toBe('B');
  });
  it('разбор строки, в том числе «#» и «b»', () => {
    expect(keyOf('Am')).toEqual({ pc: 9, minor: true });
    expect(keyOf('F#')).toEqual({ pc: 6, minor: false });
    expect(keyOf('Bbm')).toEqual({ pc: 10, minor: true });
    expect(keyOf('E♭')).toEqual({ pc: 3, minor: false });
    expect(keyOf('')).toBeNull();
    expect(keyOf('X')).toBeNull();
    expect(keyOf(null)).toBeNull();
  });
  it('сдвиг от оригинала — ближайшим путём', () => {
    expect(shiftOf(keyOf('G'), keyOf('A'))).toBe(2);
    expect(shiftOf(keyOf('G'), keyOf('E'))).toBe(-3);
    expect(shiftOf(keyOf('C'), keyOf('F♯'))).toBe(6);
    expect(shiftOf(keyOf('C'), keyOf('G'))).toBe(-5);
    expect(shiftOf(null, keyOf('G'))).toBeNull();
  });
  it('подпись: оригинал, со знаком, смена лада', () => {
    expect(shiftText(keyOf('G'), keyOf('G'))).toBe('orig');
    expect(shiftText(keyOf('G'), keyOf('A'))).toBe('+2');
    expect(shiftText(keyOf('G'), keyOf('E'))).toBe('−3');
    expect(shiftText(keyOf('G'), keyOf('Gm'))).toBe('0');
    expect(shiftText(null, keyOf('G'))).toBe('');
  });
});

describe('поиск', () => {
  it('по названию и исполнителю, без регистра и «ё»', () => {
    expect(searchSongs(songs, 'beatles').map((s) => s.id)).toEqual(['c']);
    expect(searchSongs(songs, 'елочка').map((s) => s.id)).toEqual(['b']);
  });
  it('названия с начала запроса — первыми', () => {
    expect(searchSongs(songs, 'grace').map((s) => s.id)).toEqual(['d', 'a']);
  });
  it('пустой запрос и ничего не найдено — пусто', () => {
    expect(searchSongs(songs, '  ')).toEqual([]);
    expect(searchSongs(songs, 'zzz')).toEqual([]);
  });
});

describe('подсказки', () => {
  const now = 1_800_000_000_000;
  const stats = { a: { sec: 600, last: now - 5 * DAY, added: now - 90 * DAY }, b: { sec: 3600, last: now - 20 * DAY, added: now - 100 * DAY }, c: { sec: 0, last: 0, added: now - DAY }, d: { sec: 0, last: 0, added: 0 } };
  it('часто — по времени занятий, без незанятых', () => {
    expect(suggestions(songs, stats, []).often.map((s) => s.id)).toEqual(['b', 'a']);
  });
  it('недавние — последнее занятие или добавление', () => {
    expect(suggestions(songs, stats, []).recent.map((s) => s.id)).toEqual(['c', 'a', 'b']);
  });
  it('в сет-листе — песни ближайшего, без повторов и удалённых', () => {
    expect(suggestions(songs, stats, ['d', 'x', 'd', 'a']).set.map((s) => s.id)).toEqual(['d', 'a']);
  });
  it('без статистики — пустые группы, не ошибка', () => {
    const r = suggestions(songs, undefined, undefined);
    expect(r.often).toEqual([]);
    expect(r.recent).toEqual([]);
    expect(r.set).toEqual([]);
  });
  it('ближайший сет-лист: не старше вчерашнего дня и с песнями', () => {
    expect(nearestSet([{ id: 'p', start: now - 3 * DAY, n: 2 }], now)).toBeNull();
    expect(nearestSet([{ id: 'e', start: now + DAY, n: 0 }, { id: 'n', start: now + 2 * DAY, n: 3 }], now).id).toBe('n');
    expect(nearestSet([], now)).toBeNull();
  });
});

describe('ручная песня', () => {
  it('без названия — отказ', () => {
    expect(manualSong({ title: '   ' })).toEqual({ ok: false, reason: 'title' });
  });
  it('поля чистятся, темп в пределах', () => {
    const r = manualSong({ title: '  Новая   песня ', artist: ' Хор ', bpm: '500', key: 'Dm', notes: 'Dm G' });
    expect(r.ok).toBe(true);
    expect(r.song).toEqual({ title: 'Новая песня', artist: 'Хор', bpm: 300, key: 'Dm', notes: 'Dm G' });
  });
  it('темп: пусто, мусор, дробь', () => {
    expect(bpmOf('')).toBe(0);
    expect(bpmOf('abc')).toBe(0);
    expect(bpmOf('96,4')).toBe(96);
    expect(bpmOf(5)).toBe(20);
    expect(manualSong({ title: 'x', bpm: '' }).song.bpm).toBe('');
  });
});

describe('строка вставки', () => {
  it('ссылка на песню и тональность — как строка сет-листа-копии', () => {
    const s = songLine('a', 'Amazing Grace', 'A');
    expect(s).toBe('[[s:a|Amazing Grace]] · A');
    expect(refsOf(s)).toEqual([{ kind: 's', id: 'a', title: 'Amazing Grace' }]);
    expect(songLine('a', 'Amazing Grace', '')).toBe('[[s:a|Amazing Grace]]');
  });
});
