// Тренажёр аккордов (слово автора 10.12.2026): схемы по названию, проверка игры по звуку микрофона, арпеджио, уровни. Без DOM.
// Проверка — по спектру (дБ, как у AnalyserNode.getFloatFrequencyData): звучат ли все струны аккорда и нет ли чужих звуков;
// арпеджио — по высоте каждой ноты (YIN из audio/pitch.js): так видно, какая струна глушится или дребезжит.
import { TEMPLATES, STD, notesOf, shape } from './guitarchords.js';
import { MAJ_NAMES, MIN_NAMES } from './notes.js';

export const hzOf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
export const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);

/* ---------- схемы по названию ---------- */

const ROOTS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const TYPES = { '': 'maj', m: 'min', '7': '7', maj7: 'maj7', m7: 'm7', sus2: 'sus2', sus4: 'sus4', add9: 'add9', '5': '5' };
// «C#m», «B♭», «Fmaj7» → { pc, type } или null; «F-mini» — облегчённый F (мини-баррэ на двух струнах) — свой случай
export function parseChord(name) {
  const m = /^([A-H])([#♯b♭]?)(m7|maj7|m|7|sus2|sus4|add9|5)?$/.exec(String(name || '').trim());
  if (!m) return null;
  const letter = m[1] === 'H' ? 'B' : m[1];
  let pc = ROOTS[letter] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0);
  pc = (pc + 12) % 12;
  return { pc, type: TYPES[m[3] || ''] };
}
const MINI = { 'F-mini': shape('xx3211'), 'Fm-mini': shape('xx3111') };
// Схема аккорда: открытая из сборника, иначе подвижная с самым нижним ладом. Нет такой — null
export function shapeFor(name) {
  if (MINI[name]) return MINI[name].slice();
  const c = parseChord(name);
  if (!c) return null;
  const all = TEMPLATES.filter((t) => t.root === c.pc && t.type === c.type);
  if (!all.length) return null;
  all.sort((a, b) => (b.common ? 1 : 0) - (a.common ? 1 : 0) || (a.frets.find((f) => f > 0) || 0) - (b.frets.find((f) => f > 0) || 0));
  return all[0].frets.slice();
}
// Подпись для экрана: «F-mini» — «F»
export const labelOf = (name) => String(name).replace(/-mini$/, '');
export const isBarre = (name) => {
  const f = shapeFor(name);
  if (!f) return false;
  const low = Math.min(...f.filter((x) => x > 0));
  return Number.isFinite(low) && !f.includes(0) && f.filter((x) => x === low).length >= 2;
};

/* ---------- проверка аккорда по спектру ---------- */

export const MIN_DB = -78; // тише — «не слышно»
const TOL_DB = 26; // струна считается звучащей, если не тише самой громкой более чем на столько
const LO_HZ = 70, HI_HZ = 2400;

// Громкость ноты в спектре: основной тон или гармоники (у басовых струн основной тон слабый), дБ
export function noteLevel(spec, binHz, midi) {
  const f0 = hzOf(midi), nyq = (spec.length - 1) * binHz;
  let best = -Infinity;
  [[1, 0], [2, 3], [3, 8], [4, 12]].forEach(([h, pen]) => {
    const f = f0 * h;
    if (f > nyq * 0.95) return;
    const a = Math.max(1, Math.floor((f * 0.983) / binHz)), b = Math.min(spec.length - 1, Math.ceil((f * 1.017) / binHz));
    for (let i = a; i <= b; i++) if (spec[i] - pen > best) best = spec[i] - pen;
  });
  return best;
}
export function peakDb(spec, binHz, lo = LO_HZ, hi = HI_HZ) {
  let m = -Infinity;
  for (let i = Math.max(1, Math.floor(lo / binHz)); i <= Math.min(spec.length - 1, Math.ceil(hi / binHz)); i++) if (spec[i] > m) m = spec[i];
  return m;
}
// Допустимые высоты (классы), кроме самих нот: 2-я…4-я гармоники дают ту же ноту, квинту и (слабо) терцию
const allowedPcs = (midis) => {
  const s = new Set();
  midis.forEach((m) => { s.add(m % 12); s.add((m + 7) % 12); s.add((m + 4) % 12); s.add((m + 3) % 12); });
  return s;
};
// Громкие вершины спектра, которых нет в аккорде (лишняя струна, чужой аккорд) → классы высот
function strayPcs(spec, binHz, midis, ref) {
  const ok = allowedPcs(midis), out = new Set();
  for (let i = Math.max(2, Math.floor(LO_HZ / binHz)); i <= Math.min(spec.length - 2, Math.ceil(1500 / binHz)); i++) {
    if (spec[i] < ref - 10 || spec[i] < spec[i - 1] || spec[i] < spec[i + 1]) continue;
    // уточнение по соседям (парабола) — точнее частота вершины
    const a = spec[i - 1], b = spec[i], c = spec[i + 1], d = a - 2 * b + c, sh = d ? (0.5 * (a - c)) / d : 0, f = (i + sh) * binHz, m = midiOf(f), r = Math.round(m);
    if (Math.abs(m - r) > 0.35) continue; // между нотами — не нота (шум, биения)
    if (!ok.has(((r % 12) + 12) % 12)) out.add(((r % 12) + 12) % 12);
  }
  return [...out];
}
// Результат: { state: 'quiet' | 'ok' | 'missing' | 'extra', missing: [номера струн 1…6 (1 — тонкая)], extra: [классы высот], ref }
export function checkChord(spec, binHz, frets, tuning = STD) {
  const ref = peakDb(spec, binHz);
  if (!(ref > MIN_DB)) return { state: 'quiet', missing: [], extra: [], ref };
  const ms = notesOf(frets, tuning), missing = [];
  ms.forEach((m, i) => { if (m != null && noteLevel(spec, binHz, m) < ref - TOL_DB) missing.push(6 - i); });
  if (missing.length) return { state: 'missing', missing, extra: [], ref };
  const extra = strayPcs(spec, binHz, ms.filter((m) => m != null), ref);
  return extra.length ? { state: 'extra', missing: [], extra, ref } : { state: 'ok', missing: [], extra: [], ref };
}

// Накопитель кадров: аккорд принят, когда «ok» держится N кадров подряд (≈ 0,3 с при шаге 50 мс)
export function createHold(need = 4) {
  let n = 0, last = null;
  return {
    push(res) { n = res.state === 'ok' ? n + 1 : 0; last = res; return n >= need; },
    get last() { return last; },
    reset() { n = 0; last = null; },
  };
}

/* ---------- арпеджио: струна за струной ---------- */

// Ноты арпеджио — звучащие струны от низкой к высокой: [{ midi, str (1…6, 1 — тонкая) }]
export function arpNotes(frets, tuning = STD) {
  return notesOf(frets, tuning).map((m, i) => (m == null ? null : { midi: m, str: 6 - i })).filter(Boolean);
}
// Следящий за арпеджио: push(hz) каждые ≈ 40 мс (0 — тишина или нет ясной ноты). Нота принимается, когда ровно звучит 3 кадра
// в пределах 40 центов; чужая ровная нота — ошибка (wrong), зачёт не теряется. После принятой ноты нужен спад или смена
// высоты — иначе одна и та же нота не пройдёт дважды.
export function createArp(notes) {
  let idx = 0, run = 0, runMidi = null, lastAccepted = null, wrong = 0, lastWrong = null;
  const near = (hz, m) => Math.abs(midiOf(hz) - m) * 100 < 40;
  return {
    get index() { return idx; },
    get done() { return idx >= notes.length; },
    get wrong() { return wrong; },
    get lastWrong() { return lastWrong; },
    push(hz) {
      if (idx >= notes.length) return { event: 'done' };
      if (!(hz > 0)) { run = 0; runMidi = null; lastAccepted = null; return { event: 'silence' }; }
      const m = midiOf(hz), r = Math.round(m);
      if (runMidi != null && Math.abs(m - runMidi) * 100 < 40) run++; else { run = 1; runMidi = m; }
      if (lastAccepted != null && Math.abs(m - lastAccepted) * 100 < 40) return { event: 'hold' };
      if (run < 3) return { event: 'hear', midi: r };
      if (near(hz, notes[idx].midi)) { lastAccepted = m; run = 0; idx++; return { event: idx >= notes.length ? 'done' : 'ok', index: idx - 1 }; }
      if (run === 4) { wrong++; lastWrong = r; return { event: 'wrong', midi: r, expect: notes[idx].midi }; }
      return { event: 'hear', midi: r };
    },
    reset() { idx = 0; run = 0; runMidi = null; lastAccepted = null; wrong = 0; lastWrong = null; },
  };
}

/* ---------- смена аккордов под метроном ---------- */

// Расписание по тактам: [{ chord, bar }]; beats — долей в такте
export const changePlan = (chords, bars) => Array.from({ length: bars }, (_, i) => ({ chord: chords[i % chords.length], bar: i }));
// Итог такта: слышался ли нужный аккорд хотя бы раз во второй половине такта (первые доли — смена рукой)
export const barOk = (frames, beats = 4) => frames.some((f) => f.beat >= beats / 2 && f.ok);

/* ---------- песня как круг аккордов ---------- */

const CHORD_TOKEN = /^[A-H][#♯b♭]?(?:m7|maj7|m|7|sus2|sus4|add9|5)?(?:\/[A-H][#♯b♭]?)?$/;
// Из текста песни — последовательность аккордов (один аккорд = один такт): строки, где почти все слова — аккорды; «[…]» и пустые пропускаются
export function songChords(notes) {
  const out = [];
  String(notes || '').split('\n').forEach((line) => {
    const L = line.trim();
    if (!L || /^\[.*\]$/.test(L) || /^\{.*\}$/.test(L)) return;
    const w = L.replace(/[|]/g, ' ').split(/\s+/).filter(Boolean);
    if (!w.length || w.filter((x) => CHORD_TOKEN.test(x)).length < w.length * 0.8) return;
    w.filter((x) => CHORD_TOKEN.test(x)).forEach((x) => out.push(x.replace(/\/.*/, '').replace('H', 'B')));
  });
  return out;
}
export const uniqueChords = (list) => [...new Set(list)];

/* ---------- уроки ---------- */

// Урок: set — аккорды; mode — 'chord' (сыграть аккорд), 'arp' (арпеджио — чистота каждой струны), 'change' (смена под метроном);
// n — сколько заданий (для change — тактов); sec — время на задание, null — без ограничения; bpm — темп смены.
const L = (id, mode, set, n, extra = {}) => ({ id, mode, set, n, sec: null, ...extra });
export const CHORD_COURSE = [
  { id: 'open', book: 'chords', lessons: [
    L('o1', 'chord', ['Em', 'Am'], 5), L('o2', 'chord', ['E', 'A', 'D'], 6), L('o3', 'chord', ['C', 'G', 'Dm', 'E', 'A'], 6),
    L('o4', 'chord', ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm', 'D7', 'A7', 'E7'], 8, { sec: 20 }),
  ] },
  { id: 'clean', book: 'chords', lessons: [
    L('k1', 'arp', ['Em', 'Am'], 4), L('k2', 'arp', ['E', 'A', 'D'], 5), L('k3', 'arp', ['C', 'G', 'Dm', 'Am', 'Em'], 6),
    L('k4', 'arp', ['C', 'G', 'Dm', 'Am', 'Em', 'E', 'A', 'D'], 6, { sec: 20 }),
  ] },
  { id: 'change', book: 'metronome', lessons: [
    L('s1', 'change', ['Em', 'Am'], 8, { bpm: 50 }), L('s2', 'change', ['Am', 'C'], 8, { bpm: 60 }), L('s3', 'change', ['G', 'C', 'D'], 9, { bpm: 70 }),
    L('s4', 'change', ['Am', 'C', 'D', 'Em'], 12, { bpm: 80 }),
  ] },
  { id: 'barre', book: 'chords', lessons: [
    L('b1', 'chord', ['F-mini'], 5), L('b2', 'chord', ['F'], 5), L('b3', 'chord', ['Bm', 'B♭'], 6), L('b4', 'chord', ['F', 'Bm', 'B♭', 'Fm', 'B'], 6),
    L('b5', 'arp', ['F', 'Bm'], 4), L('b6', 'chord', ['F', 'Bm', 'B♭', 'Fm', 'B', 'C#m'], 8, { sec: 20 }),
  ] },
  { id: 'move', book: 'chords', lessons: [
    L('m1', 'chord', ['G', 'A', 'C#m', 'F#m'], 6), L('m2', 'change', ['E', 'C#m', 'A', 'B'], 12, { bpm: 70 }), L('m3', 'change', ['C', 'Am', 'F', 'G'], 12, { bpm: 90 }),
    L('m4', 'change', ['E', 'C#m', 'A', 'B'], 16, { bpm: 110 }),
  ] },
];
export const lessonN = (l) => l.n;

// Задания урока: для chord / arp — n аккордов без повтора подряд (генератор rng — для тестов); для change — расписание по тактам
export function planOf(lesson, rng = Math.random) {
  if (lesson.mode === 'change') return changePlan(lesson.set, lesson.n).map((x) => x.chord);
  const out = [];
  for (let i = 0; i < lesson.n; i++) {
    const pool = lesson.set.filter((x) => x !== out[i - 1]);
    out.push(pool.length ? pool[Math.floor(rng() * pool.length)] : lesson.set[0]);
  }
  return out;
}
// Название для имён: «E», «C♯m» — в сборнике схем
export const rootLabel = (pc, minor = false) => (minor ? MIN_NAMES : MAJ_NAMES)[((pc % 12) + 12) % 12] + (minor ? 'm' : '');
