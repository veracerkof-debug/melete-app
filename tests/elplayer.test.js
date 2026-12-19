import { describe, it, expect } from 'vitest';
import { longLimitSec, isLong } from '../src/audio/elplayer.js';

describe('длинные записи сцены идут потоком (19.12.2026)', () => {
  it('порог по памяти устройства: от 5 до 20 минут, память неизвестна — 10', () => {
    expect(longLimitSec(0)).toBe(600);
    expect(longLimitSec(undefined)).toBe(600);
    expect(longLimitSec(1)).toBe(300);
    expect(longLimitSec(4)).toBe(600);
    expect(longLimitSec(8)).toBe(1200);
    expect(longLimitSec(64)).toBe(1200);
  });
  it('час записи — потоком на любом телефоне; песня на 4 минуты — в память (со сдвигом)', () => {
    for (const gb of [0, 2, 4, 8]) { expect(isLong(3600, 60e6, gb)).toBe(true); expect(isLong(240, 4e6, gb)).toBe(false); }
    expect(isLong(900, 20e6, 8)).toBe(false); // 15 минут при 8 ГБ — ещё в память
    expect(isLong(900, 20e6, 4)).toBe(true);
  });
  it('нет длины — по размеру файла', () => {
    expect(isLong(0, 150e6, 4)).toBe(true);
    expect(isLong(0, 5e6, 4)).toBe(false);
    expect(isLong(0, 0, 4)).toBe(false);
  });
});
