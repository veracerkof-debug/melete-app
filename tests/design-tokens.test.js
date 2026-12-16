import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Правило дизайн-кода (12.12.2026, docs/design-system.md, дневник docs/diary.md): радиус скругления берётся из токенов
// (--r-1…--r-4, --r-pill), а не вписывается числом. Исключения: 0–3 px (острые углы, полоски), 25 px и больше (особые формы листов и плашек)
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.css') ? [p] : []; });

describe('токены дизайна', () => {
  it('border-radius в CSS — токен, а не число 4…24 px', () => {
    const bad = [];
    for (const f of walk('src')) {
      const css = readFileSync(f, 'utf8');
      for (const m of css.matchAll(/border-radius:\s*(\d+)px(?=\s*[;}!])/g)) { const n = +m[1]; if (n >= 4 && n <= 24) bad.push(f + ': ' + m[0]); }
    }
    expect(bad, 'вместо числа — var(--r-1…--r-4): ' + bad.slice(0, 8).join('; ')).toEqual([]);
  });
  it('токены радиуса определены', () => {
    const t = readFileSync('src/styles/tokens.css', 'utf8');
    for (const k of ['--r-1', '--r-2', '--r-3', '--r-4', '--r-pill']) expect(t).toContain(k + ':');
  });
});
