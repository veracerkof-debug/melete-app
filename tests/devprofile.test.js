import { describe, it, expect } from 'vitest';
import { chromiumVersion, androidVersion, classify, resolveMode, normMode, blocking, probe, capsOf } from '../src/core/devprofile.js';

const UA7 = 'Mozilla/5.0 (Linux; Android 7.0; SM-G930F Build/NRD90M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/83.0.4103.106 Mobile Safari/537.36';
describe('профиль устройства', () => {
  it('версия Chromium и Android из userAgent', () => {
    expect(chromiumVersion(UA7)).toBe(83);
    expect(androidVersion(UA7)).toBe(7);
    expect(chromiumVersion('Mozilla/5.0 Firefox/120')).toBe(0);
    expect(chromiumVersion(null)).toBe(0);
  });
  it('слабое: мало памяти и ядер, старый WebView', () => {
    expect(classify({ mem: 2, cores: 4, chromium: 83 }).tier).toBe('weak');
    expect(classify({ mem: 1, cores: 4 }).tier).toBe('weak');
    expect(classify({ chromium: 75 }).tier).toBe('weak');
  });
  it('обычное: средний телефон не считается слабым, неизвестное не наказывается', () => {
    expect(classify({ mem: 4, cores: 8, chromium: 120 }).tier).toBe('normal');
    expect(classify({ mem: 4, cores: 4, chromium: 110 }).tier).toBe('normal'); // 1 балл
    expect(classify({}).tier).toBe('normal');
    expect(classify({ mem: 0, cores: 0, chromium: 0 }).tier).toBe('normal');
  });
  it('сильное: 8 ГБ, 8 ядер, свежий движок', () => {
    expect(classify({ mem: 8, cores: 8, chromium: 130 }).tier).toBe('strong');
    expect(classify({ mem: 8, cores: 8, chromium: 130, jank: 2000 }).tier).toBe('weak'); // замер важнее паспорта
  });
  it('замер подвисаний: долгие задачи складываются сверх 50 мс', () => {
    expect(blocking([40, 120, 300])).toBe(70 + 250);
    expect(classify({ mem: 4, cores: 4, jank: 700 }).score).toBe(2);
    expect(classify({ mem: 4, cores: 4, jank: 700 }).tier).toBe('normal');
    expect(classify({ mem: 2, cores: 8, jank: 700 }).tier).toBe('weak');
  });
  it('нет нужных API — баллы', () => {
    expect(classify({ caps: { worklet: false, wasm: false } }).tier).toBe('weak');
    expect(classify({ caps: { simd: false, pitchKeep: false } }).tier).toBe('normal');
  });
  it('режим: авто идёт за профилем, ручной — как выбрано', () => {
    const weak = { tier: 'weak' }, ok = { tier: 'normal' };
    expect(resolveMode('auto', weak).eco).toBe(true);
    expect(resolveMode('auto', ok).eco).toBe(false);
    expect(resolveMode('normal', weak).eco).toBe(false);
    expect(resolveMode('eco', ok)).toMatchObject({ eco: true, hideExtra: true, warnExtra: true });
    expect(normMode('мусор')).toBe('auto');
    expect(resolveMode(undefined, null).eco).toBe(false);
  });
  it('probe не падает на пустом и сломанном окружении, ошибки собираются', () => {
    expect(probe({}).caps.wasm).toBe(false);
    const r = probe({ navigator: { userAgent: UA7, deviceMemory: 2, hardwareConcurrency: 4 }, WebAssembly: { validate() { throw new Error('boom'); } } });
    expect(r.mem).toBe(2); expect(r.chromium).toBe(83); expect(r.errs.length).toBeGreaterThan(0);
    expect(capsOf({}).worklet).toBe(false);
  });
});
