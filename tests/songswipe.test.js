import { describe, it, expect } from 'vitest';
import { settle, SW } from '../src/core/screens/songswipe.js';

describe('смахивание строки песни: что делать, когда палец отпущен', () => {
  it('быстро вправо дальше порога — в сет-лист; короче порога — ничего', () => {
    expect(settle(SW.min + 10, false, 'r')).toBe('set');
    expect(settle(SW.min - 10, false, 'r')).toBe('close');
    expect(settle(SW.min + 40, false, '')).toBe('close'); // медленно или с вертикальным ходом — жест не засчитан
  });
  it('влево — открыть «Удалить»: быстро или медленно за половину кнопки', () => {
    expect(settle(-SW.min - 5, false, 'l')).toBe('open');
    expect(settle(-SW.open / 2 - 1, false, '')).toBe('open');
    expect(settle(-20, false, '')).toBe('close');
  });
  it('открытая строка: вправо — закрыть без действия, влево — остаётся открытой', () => {
    expect(settle(SW.min + 30, true, 'r')).toBe('close');
    expect(settle(-15, true, '')).toBe('open');
  });
});
