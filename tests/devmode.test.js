import { describe, it, expect } from 'vitest';
globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ style: {} }) };
globalThis.navigator ??= { language: 'ru' };
const { createDevMode } = await import('../src/core/devmode.js');
const { defaultOffTools, RARE_TOOLS, setWeakHide } = await import('../src/core/groups.js');
const { resolvePerf, setAutoEco } = await import('../src/audio/perf.js');

const WEAK = { navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 7.0) Chrome/80.0.3987.162 Mobile', deviceMemory: 2, hardwareConcurrency: 4 } };
const API = { AudioWorkletNode: function () {}, HTMLMediaElement: { prototype: { preservesPitch: true } }, SharedArrayBuffer: function () {}, crossOriginIsolated: true };
const GOOD = { ...API, navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile', deviceMemory: 8, hardwareConcurrency: 8 }, WebAssembly: { validate: () => true } };
const mk = (env, device = {}) => { const logs = []; const dm = createDevMode(device, { env, log: (c, m, l) => logs.push([c, m, l]), save() {} }); return { dm, logs, device }; };

describe('режим устройства', () => {
  it('слабое: экономный звук и скрытые дополнительные, сохранённая настройка звука не тронута', () => {
    const { dm, logs } = mk(WEAK, {});
    expect(dm.weak).toBe(true); expect(dm.eco).toBe(true); expect(dm.hideExtra).toBe(true);
    expect(resolvePerf('full')).toBe('eco');
    expect(defaultOffTools()).toEqual(expect.arrayContaining([...RARE_TOOLS, 'drone', 'piano', 'studio']));
    expect(defaultOffTools()).not.toContain('audio'); expect(defaultOffTools()).not.toContain('theory');
    expect(logs.some((l) => l[0] === 'device')).toBe(true);
  });
  it('обычное устройство и ручное «обычный» — ничего не прячет', () => {
    const a = mk(GOOD); expect(a.dm.weak).toBe(false); expect(resolvePerf('full')).toBe('full'); expect(defaultOffTools()).toEqual(RARE_TOOLS);
    const b = mk(WEAK, { devmode: { mode: 'normal' } }); expect(b.dm.weak).toBe(false); expect(resolvePerf('full')).toBe('full');
  });
  it('ручной «экономный» на сильном устройстве; переключение на ходу', () => {
    const { dm } = mk(GOOD); expect(dm.eco).toBe(false);
    dm.setMode('eco'); expect(dm.eco).toBe(true); expect(resolvePerf('full')).toBe('eco');
    dm.setMode('auto'); expect(dm.eco).toBe(false);
    dm.setMode('мусор'); expect(dm.mode).toBe('auto');
  });
  it('предупреждение об инструменте — один раз и только для дополнительных на слабом', () => {
    const { dm } = mk(WEAK, {});
    expect(dm.warnOpen('metro')).toBe(false);
    expect(dm.warnOpen('piano')).toBe(true); expect(dm.warnOpen('piano')).toBe(false);
    expect(dm.warnOpen('drone')).toBe(true);
    expect(mk(GOOD).dm.warnOpen('piano')).toBe(false);
  });
  it('сломанное окружение не роняет запуск', () => {
    const { dm, logs } = mk({ ...API, navigator: null, WebAssembly: { validate() { throw new Error('x'); } } });
    expect(dm.profile.tier).toBe('normal'); expect(logs.length).toBeGreaterThan(0);
    setAutoEco(false); setWeakHide(false);
  });
});
