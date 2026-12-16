import { describe, it, expect } from 'vitest';
import { cleanKeys, allKeys, pickKey, addKey, dropKey } from '../src/core/songkeys.js';

describe('несколько тональностей у песни', () => {
  it('чистка: мусор, повторы и действующая убираются', () => {
    expect(cleanKeys(['Am', 'Am', 'zz', 'G', 5, 'C'], 'C')).toEqual(['Am', 'G']);
    expect(cleanKeys(null, 'C')).toEqual([]);
  });
  it('все: действующая первой', () => {
    expect(allKeys({ key: 'E', keys: ['G', 'F♯m'] })).toEqual(['E', 'G', 'F♯m']);
    expect(allKeys({ key: null })).toEqual([]);
  });
  it('выбор меняет местами с действующей, порядок остальных сохраняется', () => {
    const s = { key: 'E', keys: ['G', 'A'] };
    expect(pickKey(s, 'G')).toBe(true);
    expect(s).toEqual({ key: 'G', keys: ['E', 'A'] });
    expect(pickKey(s, 'G')).toBe(false);
    expect(pickKey(s, 'B')).toBe(true); // новая тональность тоже принимается
    expect(s.keys).toEqual(['G', 'E', 'A']);
    expect(pickKey(s, 'не тональность')).toBe(false);
  });
  it('добавить и убрать; пустой список удаляется', () => {
    const s = { key: 'Am' };
    expect(addKey(s, 'Gm')).toBe(true); expect(addKey(s, 'Gm')).toBe(false); expect(addKey(s, 'Am')).toBe(false);
    expect(s.keys).toEqual(['Gm']);
    expect(dropKey(s, 'Gm')).toBe(true);
    expect('keys' in s).toBe(false);
    expect(dropKey(s, 'Gm')).toBe(false);
  });
  it('не больше 8 тональностей', () => {
    const s = { key: 'C', keys: [] };
    for (const k of ['D', 'E', 'F', 'G', 'A', 'B', 'Dm', 'Em', 'Fm']) addKey(s, k);
    expect(allKeys(s).length).toBe(8);
  });
});
