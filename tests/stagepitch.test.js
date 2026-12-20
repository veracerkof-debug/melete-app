import { describe, it, expect, vi } from 'vitest';
import { shiftOk, shiftClamp, shiftMode } from '../src/audio/stagepitch.js';

describe('сдвиг записи на сцене', () => {
  it('предел ±6 и целые полутоны', () => { expect(shiftClamp(9)).toBe(6); expect(shiftClamp(-9)).toBe(-6); expect(shiftClamp(2.4)).toBe(2); expect(shiftClamp('x')).toBe(0); });
  it('длина не ограничивает (длинная — потоком); без движка — нет сдвига', () => {
    vi.stubGlobal('AudioWorkletNode', function () {});
    expect(shiftOk({ dur: 200 })).toBe(true);
    expect(shiftOk({ dur: 3600 })).toBe(true); // час — тоже (20.12.2026)
    expect(shiftOk({ blob: { size: 90e6 } })).toBe(true);
    expect(shiftOk(null)).toBe(false);
    vi.unstubAllGlobals();
    expect(shiftOk({ dur: 200 })).toBe(false);
    expect(shiftOk({ dur: 3600 })).toBe(false);
  });
  it('короткая — в память, длинная — потоком, без движка — никак', () => {
    vi.stubGlobal('AudioWorkletNode', function () {});
    expect(shiftMode({ dur: 200 }, 4)).toBe('mem');
    expect(shiftMode({ dur: 3600 }, 4)).toBe('stream');
    expect(shiftMode({ dur: 900 }, 8)).toBe('mem'); // 15 минут при 8 ГБ — ещё в память
    expect(shiftMode({ dur: 900 }, 4)).toBe('stream');
    expect(shiftMode({ blob: { size: 150e6 } }, 4)).toBe('stream'); // нет длины — по размеру
    expect(shiftMode({ blob: { size: 5e6 } }, 4)).toBe('mem');
    vi.unstubAllGlobals();
    expect(shiftMode({ dur: 3600 }, 4)).toBe('');
  });
});
