// Храповик совместимости со старыми Android WebView (слово автора 13.12.2026). Граница — Chromium 88 (JS — от 80)
// (docs/tech/platforms.md, «Слабые устройства и старые WebView»). Здесь — только «можно уменьшать, увеличивать нельзя»:
//  • JS-методы новее 80 без запасного пути в core/polyfills.js — запрещены совсем;
//  • CSS-возможности новее 80 — потолок числа использований (каждая новая обязана иметь запас или не быть нужной ядру).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
// пути — через «/» и на Windows, иначе vendor и launcher попадают в подсчёт и числа растут только там
const FILES = walk('src').map((f) => f.replace(/\\/g, '/')).filter((f) => /\.(css|js)$/.test(f) && !f.includes('/vendor/') && !f.includes('src/launcher/') && !f.endsWith('polyfills.js'));
const TEXT = new Map(FILES.map((f) => [f, readFileSync(f, 'utf8')]));
const count = (kind, re) => { let n = 0; for (const [f, s] of TEXT) if (f.endsWith('.' + kind)) n += (s.match(re) || []).length; return n; };

// JS: API новее Chromium 80, которых нет в polyfills.js, — нельзя (на старом WebView это TypeError и белый экран)
const JS_FORBIDDEN = [
  ['Array.prototype.toSorted/toReversed/toSpliced/with (110)', /\.(toSorted|toReversed|toSpliced)\(/g],
  ['Object.groupBy / Map.groupBy (117)', /\b(Object|Map)\.groupBy\(/g],
  ['Promise.withResolvers (119)', /Promise\.withResolvers/g],
  ['Array.fromAsync (121)', /Array\.fromAsync/g],
  ['URL.canParse (120)', /URL\.canParse\(/g],
  ['Intl.Segmenter (87)', /Intl\.Segmenter/g],
  ['navigator.locks (69, но не в WebView-дополнениях)', /navigator\.locks/g],
  ['String.isWellFormed (111)', /\.isWellFormed\(/g],
  ['ReadableStream async iteration (124)', /for await \([^)]*of [a-z.]*body\b/g],
];
// CSS: потолки (текущее число — на 13.12.2026; уменьшать можно, увеличивать — нет)
const CSS_CEIL = {
  'container-queries (@container, 105)': [/@container/g, 69],
  'cq-единицы (cqw, cqh…, 105)': [/\d(cqw|cqh|cqi|cqb|cqmin|cqmax)\b/g, 300],
  ':has() (105)': [/:has\(/g, 78],
  'aspect-ratio (88)': [/aspect-ratio\s*:/g, 46],
  ':is()/:where() (88 — сборка раскрывает)': [/:(is|where)\(/g, 218],
  'dvh/svh/lvh (108)': [/\d(dvh|svh|lvh|dvw)\b/g, 4],
  'text-wrap (114)': [/text-wrap\s*:/g, 2],
  'логические inset-/margin-inline (87)': [/(inset-inline|inset-block|margin-inline|margin-block|padding-inline|padding-block)\s*:/g, 19],
  'CSS-вложенность (112)': [/^\s*&[ .:[{]/gm, 0],
  '@layer (99)': [/@layer\b/g, 0],
  '@property (85; одно упоминание — в комментарии)': [/@property\b/g, 1],
  'light-dark() (123)': [/light-dark\(/g, 0],
  'oklch/oklab/lab() (111; все — внутри @supports в show.css)': [/\b(oklch|oklab|lab|lch)\(/g, 7],
};

// JS-синтаксис новее Chromium 88 в своём коде: сборка его не переписывает (target es2022 — см. vite.config.js), старый WebView упал бы на разборе
const JS_SYNTAX = [
  ['статические блоки классов static {…} (94)', /^\s*static\s*\{/gm],
  ['await на верхнем уровне модуля (89)', /^await\s/gm],
];
describe('совместимость: Chromium 88 как граница полного вида (80 — синтаксис JS)', () => {
  JS_SYNTAX.forEach(([name, re]) => it('JS-синтаксис без ' + name, () => {
    const bad = []; for (const [f, s] of TEXT) if (f.endsWith('.js') && (s.match(re) || []).length) bad.push(f);
    expect(bad).toEqual([]);
  }));
  JS_FORBIDDEN.forEach(([name, re]) => it('JS без ' + name, () => {
    const bad = []; for (const [f, s] of TEXT) if (f.endsWith('.js') && (s.match(re) || []).length) bad.push(f);
    expect(bad, 'нужен запас в src/core/polyfills.js или другой путь').toEqual([]);
  }));
  Object.entries(CSS_CEIL).forEach(([name, [re, max]]) => it('CSS: ' + name + ' — не больше ' + max, () => {
    expect(count('css', re), 'число выросло: нужен запас (@supports) или обойтись без').toBeLessThanOrEqual(max);
  }));
  it('color-mix(): в пользовательских свойствах (--x: …) — не больше текущих (запас им при сборке не ставится)', () => {
    expect(count('css', /^\s*--[\w-]+\s*:[^;]*color-mix\(/gm)).toBeLessThanOrEqual(53);
  });
  it('color-mix(): в JS — только через ui/cmix.js (там запасной цвет)', () => {
    const bad = []; for (const [f, s] of TEXT) if (f.endsWith('.js') && !f.endsWith('cmix.js') && /color-mix\(/.test(s)) bad.push(f);
    expect(bad).toEqual([]);
  });
  it('запасные методы на месте: at, findLast, replaceAll, hasOwn, replaceChildren', async () => {
    await import('../src/core/polyfills.js');
    expect([1, 2, 3].at(-1)).toBe(3); expect('abc'.replaceAll('b', 'x')).toBe('axc'); expect(Object.hasOwn({ a: 1 }, 'a')).toBe(true);
    expect([1, 2, 3].findLast((x) => x < 3)).toBe(2);
  });
  it('запасные методы работают сами по себе (в песочнице без родных)', async () => {
    const vm = await import('node:vm'), src = readFileSync('src/core/polyfills.js', 'utf8');
    const out = vm.runInNewContext('delete Array.prototype.at; delete String.prototype.at; delete Array.prototype.findLast; delete Array.prototype.findLastIndex; delete String.prototype.replaceAll; delete Object.hasOwn;\n' + src +
      '\n[[1,2,3].at(-1), [1,2,3].at(5), "abc".at(-1), [1,2,3].findLast((x) => x < 3), [1,2,3].findLastIndex((x) => x > 5), "a.b.a".replaceAll("a", "x"), "aXa".replaceAll(/a/g, "y"), Object.hasOwn({ a: 1 }, "a"), Object.hasOwn({}, "b")]');
    expect(out).toEqual([3, undefined, 'c', 2, -1, 'x.b.x', 'yXy', true, false]);
  });
});
