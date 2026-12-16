// Тренажёр гамм (слово автора 10.12.2026): путь по грифу — какую ноту играть следующей, палец, проверка по высоте звука. Без DOM.
// Хроматика начинается с 5-го лада: 5, 6, 7, 8 на 6-й струне, затем так же на 5-й и далее на всех струнах — вверх и вниз.
import { STD } from './guitarchords.js';
import { midiOf } from './chordtrain.js';

export const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
export const midiAt = (str, fret) => STD[6 - str] + fret; // str: 1 — тонкая … 6 — низкая
export const noteName = (midi) => NAMES[((midi % 12) + 12) % 12];

// Хроматика: на каждой струне ладов fretsPer подряд от start, струны по порядку from → to
export function chromaticPath({ start = 5, per = 4, from = 6, to = 1, dir = 'updown' } = {}) {
  const up = [];
  const step = from >= to ? -1 : 1;
  for (let s = from; step < 0 ? s >= to : s <= to; s += step) for (let k = 0; k < per; k++) up.push({ str: s, fret: start + k, midi: midiAt(s, start + k) });
  if (dir === 'up') return up;
  const down = up.slice(0, -1).reverse(); // верхняя нота — одна, на повороте не повторяется
  return dir === 'down' ? up.slice().reverse() : [...up, ...down];
}

// Положение гаммы: окно ладов [lo, hi] вокруг первого лада тоники на 6-й струне; ноты гаммы в окне от тоники вверх по высоте
export function scalePath({ root = 0, type = 'major', dir = 'updown', octaves = 1 } = {}) {
  const ivs = SCALES[type] || SCALES.major, set = new Set(ivs.map((i) => (i + root) % 12));
  let r = (root - (STD[0] % 12) + 12) % 12; if (r === 0) r = 12; // тоника на 6-й струне: лад r
  const lo = r >= 2 ? r - 1 : 0, hi = Math.max(lo + 4, r + 3);
  const cand = [];
  for (let s = 6; s >= 1; s--) for (let f = lo; f <= hi; f++) { const m = midiAt(s, f); if (set.has(m % 12)) cand.push({ str: s, fret: f, midi: m }); }
  const start = midiAt(6, r), top = start + 12 * octaves + 4; // от тоники и немного выше октавы — ровно то, что лежит в окне
  const seen = new Map();
  cand.filter((c) => c.midi >= start && c.midi <= top).sort((a, b) => a.midi - b.midi || b.str - a.str).forEach((c) => { if (!seen.has(c.midi)) seen.set(c.midi, c); });
  const up = [...seen.values()];
  if (dir === 'up') return up;
  if (dir === 'down') return up.slice().reverse();
  return [...up, ...up.slice(0, -1).reverse()];
}

// Палец по ладу: окно из четырёх ладов — первый палец на нижнем; открытая струна — 0
export function fingerOf(fret, base) { return fret === 0 ? 0 : Math.max(1, Math.min(4, fret - base + 1)); }
export const baseFret = (path) => { const f = path.filter((p) => p.fret > 0).map((p) => p.fret); return f.length ? Math.min(...f) : 1; };

// Видимая область грифа: [от, до] лад (с запасом), не меньше шести ладов
export function viewOf(path) {
  const fr = path.map((p) => p.fret), lo = Math.max(0, Math.min(...fr) - 1);
  let hi = Math.max(...fr) + 1; if (hi - lo < 5) hi = lo + 5;
  return [lo, hi];
}

// Слышна ли нота в кадрах высоты за шаг (hz на кадр; 0 — нет ясной ноты): не меньше need кадров в пределах 40 центов
export function stepHeard(frames, midi, need = 2) {
  let n = 0;
  frames.forEach((hz) => { if (hz > 0 && Math.abs(midiOf(hz) - midi) * 100 < 40) n++; });
  return n >= need;
}

/* ---------- уроки ---------- */

// Урок: kind — 'chrom' | 'major' | 'minor'; root — тоника гаммы (класс высоты); dir; mode — 'free' (ждёт ноту) | 'metro' (по метроному, sub нот на долю);
// strings — на скольких струнах (хроматика); bpm; score — доля верных нот
const C = (id, extra) => ({ id, kind: 'chrom', mode: 'free', dir: 'up', ...extra });
const S = (id, kind, root, extra) => ({ id, kind, root, mode: 'free', dir: 'updown', ...extra });
export const SCALE_COURSE = [
  { id: 'chrom', book: 'scales', lessons: [
    C('c1', { from: 6, to: 6 }), C('c2', { from: 6, to: 5 }), C('c3', { from: 6, to: 1 }), C('c4', { from: 6, to: 1, dir: 'updown' }),
    C('c5', { from: 6, to: 1, dir: 'updown', mode: 'metro', bpm: 60, sub: 1 }), C('c6', { from: 6, to: 1, dir: 'updown', mode: 'metro', bpm: 80, sub: 1 }),
    C('c7', { from: 6, to: 1, dir: 'updown', mode: 'metro', bpm: 80, sub: 2 }),
  ] },
  { id: 'major', book: 'scales', lessons: [
    S('a1', 'major', 0), S('a2', 'major', 7), S('a3', 'major', 5), S('a4', 'major', 2, { dir: 'updown' }),
    S('a5', 'major', 0, { mode: 'metro', bpm: 60, sub: 1 }), S('a6', 'major', 9, { mode: 'metro', bpm: 70, sub: 1 }),
  ] },
  { id: 'minor', book: 'scales', lessons: [
    S('n1', 'minor', 9), S('n2', 'minor', 4), S('n3', 'minor', 2), S('n4', 'minor', 9, { mode: 'metro', bpm: 60, sub: 1 }), S('n5', 'minor', 4, { mode: 'metro', bpm: 70, sub: 1 }),
  ] },
];
export const pathOf = (l) => (l.kind === 'chrom' ? chromaticPath({ start: l.start || 5, from: l.from, to: l.to, dir: l.dir }) : scalePath({ root: l.root, type: l.kind, dir: l.dir }));
export const titleParts = (l) => (l.kind === 'chrom' ? { kind: 'chrom' } : { kind: l.kind, root: NAMES[l.root] });
