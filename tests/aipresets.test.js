import { describe, it, expect } from 'vitest';
import { PRESETS, presetOf, tiersOf, tierOfModel, defTier } from '../src/core/ai/presets.js';
import { checkUrl, FORMATS } from '../src/core/ai/config.js';
describe('готовые подключения', () => {
  it('адреса проходят проверку, форматы известны', () => {
    for (const p of PRESETS) { expect(checkUrl(p.url).ok).toBe(true); expect(FORMATS).toContain(p.format); }
  });
  it('поставщик определяется по адресу', () => {
    expect(presetOf({ url: 'https://api.anthropic.com/' }).id).toBe('claude');
    expect(presetOf({ url: 'https://my.host/v1' })).toBe(null);
  });
  it('«Быстрая / Умная / Мощная»: каждая ступень — модель из списка поставщика, умолчание — золотая середина', () => {
    for (const p of PRESETS) for (const x of tiersOf(p)) expect(p.models).toContain(x.model);
    const claude = PRESETS.find((p) => p.id === 'claude');
    expect(tiersOf(claude).map((x) => x.id)).toEqual(['fast', 'smart', 'strong']);
    expect(defTier(claude)).toBe('smart');
    expect(tierOfModel(claude, 'claude-opus-5-5')).toBe('strong');
    expect(tierOfModel(claude, 'другая')).toBe('');
    const ds = PRESETS.find((p) => p.id === 'deepseek');
    expect(tiersOf(ds).map((x) => x.id)).toEqual(['fast', 'strong']); expect(defTier(ds)).toBe('fast');
    expect(tiersOf(PRESETS.find((p) => p.id === 'openrouter'))).toEqual([]); // модель вписывается вручную
  });
});
