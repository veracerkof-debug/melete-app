import { describe, it, expect, vi } from 'vitest';
import { shiftOk, shiftClamp, SHIFT_MAX_SEC } from '../src/audio/stagepitch.js';

describe('сдвиг записи на сцене', () => {
  it('предел ±6 и целые полутоны', () => { expect(shiftClamp(9)).toBe(6); expect(shiftClamp(-9)).toBe(-6); expect(shiftClamp(2.4)).toBe(2); expect(shiftClamp('x')).toBe(0); });
  it('длинная запись не берётся (память), без движка — тоже нет', () => {
    vi.stubGlobal('AudioWorkletNode', function () {});
    expect(shiftOk({ dur: 200 })).toBe(true);
    expect(shiftOk({ dur: SHIFT_MAX_SEC + 1 })).toBe(false);
    expect(shiftOk({ blob: { size: 5e6 } })).toBe(true);
    expect(shiftOk({ blob: { size: 90e6 } })).toBe(false);
    vi.unstubAllGlobals();
    expect(shiftOk({ dur: 200 })).toBe(false);
  });
});
