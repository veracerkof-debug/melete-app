// «Сбросить к заводским»: профиль (микшер) и сцена (настройки инструментов) — 12.12.2026
import { describe, it, expect } from 'vitest';
import { factory, capture } from '../src/audio/profiles.js';
import { factorySnapshot, SKIP } from '../src/core/scenes.js';

describe('заводской микшер', () => {
  it('всё на 100 %, ничего не выключено, эффекты плоские', () => {
    const f = factory();
    expect(f.master).toBe(1);
    for (const v of Object.values(f.levels)) expect(v).toBe(1);
    for (const v of Object.values(f.mute)) expect(v).toBe(false);
    expect(Object.keys(f.fx).length).toBeGreaterThan(0);
    for (const fx of Object.values(f.fx)) expect(fx.comp).toBe(0);
  });
  it('capture(заводского) совпадает по ключам с factory', () => {
    const f = factory(), mx = { master: 0.4, drone: 0.2 }, c = capture(mx);
    expect(Object.keys(c.levels).every((k) => k in f.levels)).toBe(true);
  });
});

describe('заводская сцена', () => {
  it('сбрасывает разделы инструментов и не трогает общие', () => {
    const app = { device: { drone: { pc: 3, vol: 0.1, sound: 'glass' }, piano: { oct: 6 }, arpx: { a: 1 }, mix: { drone: 0.3 }, metro: { x: 1 }, scenes: {} } };
    const s = factorySnapshot(app);
    expect(s.device.drone.pc).toBe(9);
    expect(s.device.piano.oct).toBe(4);
    expect(s.device.arpx).toEqual({});
    for (const k of SKIP) expect(s.device[k]).toBeUndefined();
  });
});
