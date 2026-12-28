// Потолок стартовой загрузки (слово автора 13.12.2026: «главные функции на слабых телефонах — быстро»).
// Собирает приложение (vite build, ~5 с) и считает JS, который браузер тянет до первого экрана: точка входа + modulepreload
// из index.html. Проверяет: (1) тяжёлые зависимости (alphaTab, pdf.js, ONNX Runtime, MediaPipe, three.js, SQLite, ffmpeg,
// шрифт нот, банк звуков) в старт не попадают — только по открытию своего модуля; (2) размер и число файлов не выше потолка.
// Храповик: потолок можно только уменьшать. Вырос — найти, что утянуло в старт (import() вместо import), а не поднять число.
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Потолки (13.12.2026, сборка dev): подняты на ~3 % от замера, чтобы мелкая правка не краснила тест
// 14.12.2026: +10 / +3 КБ на библиотеку песен (разделы, полоса букв, перенос категорий в теги; шторки «Вид списка» и «Теги» — по требованию)
// 14.12.2026, слияние 26 веток разбора экранов и оставшейся работы: каждая по отдельности укладывалась в 2760/988, вместе старт вырос до 2779/994
// (сумма новых функций главной, настроек, сцены и песен). Потолок поднят один раз до 2780/995; найти, что вынести в import(), — в ROADMAP («Осталось»)
// 15.12.2026: страница «Устройства» (screens/devices.js и её шторки) грузится при открытии настроек, а не при запуске (−70 КБ) — потолок возвращён к 2760/988
// 28.12.2026: чат с нейросетью ушёл из старта (−190 КБ, −63 КБ gzip) — потолок опущен к 2650/955
export const CEIL = { rawKB: 2650, gzKB: 955, files: 120 };
// Тяжёлые зависимости — по имени файла сборки; плюс общее правило: ни один стартовый файл, кроме точки входа, не больше 400 КБ
const HEAVY = /^(alphaTab|pdf|pdf\.worker|three\.module|sql-wasm|esm|tasks-vision|vision_bundle|ort|onnxruntime|ffmpeg|stems\.worker|mir\.worker|Bravura|sonivox|guitar-)/i;
const BIG_KB = 400;
let out = '', start = [];
beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'melete-bundle-'));
  // vite запускается тем же node, без npx: на Windows npx — это npx.cmd, и execFileSync его не находит (spawnSync npx ENOENT)
  execFileSync(process.execPath, [join('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { env: { ...process.env, MELETE_CHANNEL: 'dev' }, stdio: 'pipe', timeout: 170_000 });
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const entry = /<script[^>]*type="module"[^>]*src="\.\/(assets\/[^"]+)"/.exec(html);
  start = [entry && entry[1], ...[...html.matchAll(/rel="modulepreload"[^>]*href="\.\/(assets\/[^"]+)"/g)].map((m) => m[1])].filter(Boolean);
}, 180_000);

describe('стартовый бандл', () => {
  it('собрался: есть точка входа и предзагрузка', () => { expect(start.length).toBeGreaterThan(20); });
  it('тяжёлые зависимости в старт не попадают', () => {
    const names = start.map((f) => f.split('/').pop().replace(/-[A-Za-z0-9_-]{8}(\.\w+)$/, '$1'));
    expect(names.filter((n) => HEAVY.test(n))).toEqual([]);
    const big = start.slice(1).filter((f) => statSync(join(out, f)).size > BIG_KB * 1024);
    expect(big, 'крупный файл в старте (кроме точки входа): ' + BIG_KB + ' КБ').toEqual([]);
  });
  it('тяжёлые части лежат отдельными файлами (грузятся при открытии модуля)', () => {
    const all = readdirSync(join(out, 'assets')).join(' ');
    ['alphaTab', 'pdf', 'three.module'].forEach((n) => expect(all, n).toContain(n));
  });
  it('движок замедления (Signalsmith) не зависит от вспомогательных модулей: его код целиком уходит строкой в AudioWorklet', () => {
    const f = readdirSync(join(out, 'assets')).find((n) => /^signalsmith-stretch-.*\.js$/.test(n));
    expect(f, 'файл движка').toBeTruthy();
    const head = readFileSync(join(out, 'assets', f), 'utf8').slice(0, 200);
    expect(/^\s*import[\s{*]/.test(head), 'начинается с import — сборка вынесла вспомогательные функции за пределы строки: звук молча не играет').toBe(false);
  });
  it('размер старта не выше потолка (храповик)', () => {
    let raw = 0, gz = 0; start.forEach((f) => { const b = readFileSync(join(out, f)); raw += b.length; gz += gzipSync(b, { level: 6 }).length; });
    const r = { rawKB: Math.round(raw / 1024), gzKB: Math.round(gz / 1024), files: start.length };
    console.log('старт:', JSON.stringify(r));
    expect(r.rawKB, 'КБ без сжатия').toBeLessThanOrEqual(CEIL.rawKB);
    expect(r.gzKB, 'КБ gzip').toBeLessThanOrEqual(CEIL.gzKB);
    expect(r.files, 'файлов').toBeLessThanOrEqual(CEIL.files);
    if (existsSync(out)) rmSync(out, { recursive: true, force: true });
  });
});
