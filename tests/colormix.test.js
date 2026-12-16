import { describe, it, expect } from 'vitest';
import { fallbackOf } from '../build/colormix.js';

describe('запасное значение для color-mix()', () => {
  it('доминирующий цвет смеси', () => {
    expect(fallbackOf('color-mix(in srgb, var(--tint) 12%, transparent)')).toBe('transparent');
    expect(fallbackOf('color-mix(in srgb, var(--tint) 70%, var(--cell))')).toBe('var(--tint)');
    expect(fallbackOf('color-mix(in srgb, var(--tint) 24%, var(--cell))')).toBe('var(--cell)');
    expect(fallbackOf('color-mix(in srgb, var(--a), var(--b) 30%)')).toBe('var(--a)');
    expect(fallbackOf('color-mix(in srgb, var(--a) 50%, var(--b))')).toBe('var(--a)');
  });
  it('внутри составных значений и вложенных смесей', () => {
    expect(fallbackOf('0 10px 30px color-mix(in srgb, var(--ink) 14%, transparent)')).toBe('0 10px 30px transparent');
    expect(fallbackOf('1px solid color-mix(in srgb, var(--sep) 60%, #fff)')).toBe('1px solid var(--sep)');
    expect(fallbackOf('linear-gradient(red, color-mix(in srgb, #000 20%, white))')).toBe('linear-gradient(red, white)');
    expect(fallbackOf('color-mix(in srgb, color-mix(in srgb, #111 80%, #fff) 30%, #222)')).toBe('#222');
  });
  it('процент в calc()/var() — как 50/50, ничего не ломается', () => {
    expect(fallbackOf('color-mix(in srgb, white calc(var(--p) + 4%), transparent)')).toBe('white');
    expect(fallbackOf('color-mix(in srgb, white var(--p), transparent)')).toBe('white');
  });
  it('значение без color-mix не меняется', () => {
    expect(fallbackOf('1px solid red')).toBe('1px solid red');
  });
});

describe('плагин PostCSS', () => {
  it('после правила — блок @supports not (color-mix) с запасными значениями; пользовательские свойства и keyframes не трогает', async () => {
    const postcss = (await import('postcss')).default, { colorMixFallback } = await import('../build/colormix.js');
    const css = '.a{color:color-mix(in srgb,var(--ink) 65%,transparent);margin:0;--x:color-mix(in srgb,red 50%,blue)}@keyframes k{from{color:color-mix(in srgb,red 10%,blue)}}@media (min-width:1px){.b{background:color-mix(in srgb,var(--tint) 80%,var(--cell))!important}}';
    const out = (await postcss([colorMixFallback()]).process(css, { from: undefined })).css;
    expect(out).toContain('@supports not (color: color-mix(in srgb, red, blue))');
    expect(out).toMatch(/@supports not[^{]*\{\s*.a\s*\{\s*color:\s*var\(--ink\)/);
    expect(out).toMatch(/\.b\s*\{\s*background:\s*var\(--tint\)\s*!important/);
    expect((out.match(/@supports not/g) || []).length).toBe(2);
    expect(out).toContain('--x:color-mix'); // свойство-переменная осталась как есть
  });
});
