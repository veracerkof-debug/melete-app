// Тональность умнее (слово автора 01.12.2026): несколько независимых признаков голосуют вместе, а не один профиль по хроме.
// Признаки: аккорды записи (длительности, функции в тональности, первый и последний аккорд), модель тональности (rec.ana),
// хрома с учётом строя, бас (тоника почти всегда в басу). Каждый признак — «вероятности» 24 тональностей (12 мажорных и 12 минорных);
// сводятся произведением с весами (сумма логарифмов). Выход — лучшая и запасная тональность (частая путаница — соседняя
// по квинте и относительная) и уверенность. Чистые функции, без DOM.
const NAMES = { C: 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, F: 5, 'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8, A: 9, 'A#': 10, BB: 10, B: 11 };
const key24 = (pc, minor) => pc + (minor ? 12 : 0);
const EPS = 1e-4;

// «A:min», «C#:7», «Bb», «N» → { pc, q: 'maj'|'min'|'dim' } | null
export function parseChord(label) {
  const s = String(label || '').trim();
  if (!s || /^(N|X|\*)$/i.test(s)) return null;
  const m = s.match(/^([A-Ga-g])([#b♯♭]?)(?::|\s)?(.*)$/);
  if (!m) return null;
  const root = (m[1] + m[2].replace('♯', '#').replace('♭', 'b')).toUpperCase().replace('B', m[2] === 'b' || m[2] === '♭' ? 'B' : 'B');
  const pc = NAMES[(m[1].toUpperCase() + (m[2] === 'b' || m[2] === '♭' ? 'B' : m[2] === '#' || m[2] === '♯' ? '#' : ''))];
  if (pc == null) return null;
  const rest = m[3].toLowerCase().replace(/\/.*$/, '');
  const q = /^(dim|o|°|hdim)/.test(rest) ? 'dim' : /^(min|m(?!aj))/.test(rest) ? 'min' : 'maj';
  return { pc, q, root };
}

// Диатонические трезвучия тональности: для каждой ступени — { pc, q, w } (w — важность: тоника, доминанта, субдоминанта)
function diatonic(pc, minor) {
  const maj = [[0, 'maj', 3], [2, 'min', 1], [4, 'min', 1], [5, 'maj', 2], [7, 'maj', 2], [9, 'min', 1.2], [11, 'dim', 0.4]];
  const min = [[0, 'min', 3], [2, 'dim', 0.4], [3, 'maj', 1.2], [5, 'min', 2], [7, 'min', 1.2], [7, 'maj', 1.6], [8, 'maj', 1.5], [10, 'maj', 1.5]];
  return (minor ? min : maj).map(([d, q, w]) => ({ pc: (pc + d) % 12, q, w }));
}

const softmax = (v, beta) => { const m = Math.max(...v), e = v.map((x) => Math.exp(beta * (x - m))), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); };

// Аккорды [{ t, d, c }] → вероятности 24 тональностей | null, если аккордов мало
export function keyProbsFromChords(chords, { beta = 6 } = {}) {
  const L = (chords || []).map((x) => ({ ch: parseChord(x.c), d: Math.max(0.05, +x.d || 0.5) })).filter((x) => x.ch);
  if (L.length < 4) return null;
  const tot = L.reduce((s, x) => s + x.d, 0), first = L.slice(0, 1), last = L.slice(-1), scores = new Array(24).fill(0);
  for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) {
    const D = diatonic(pc, minor);
    let sc = 0;
    for (const x of L) {
      const hit = D.find((d) => d.pc === x.ch.pc && d.q === x.ch.q);
      sc += (hit ? hit.w : -1.2) * x.d;
    }
    sc /= tot;
    const isTonic = (x) => x.ch.pc === pc && x.ch.q === (minor ? 'min' : 'maj');
    sc += (2 * L.filter(isTonic).reduce((a, x) => a + x.d, 0)) / tot; // доля тонического аккорда: решает пару «относительные мажор и минор»
    if (first.some(isTonic)) sc += 1.0;
    if (last.some(isTonic)) sc += 0.7;
    scores[key24(pc, minor)] = sc;
  }
  return softmax(scores, beta);
}

// Ключ модели { pc, minor, conf } → вероятности: сама тональность и её частые «соседи по ошибке» (относительная, квинты)
export function keyProbsFromModel(k) {
  if (!k || k.pc == null) return null;
  const c = Math.max(0.05, Math.min(1, k.conf == null ? 0.5 : k.conf)), p = new Array(24).fill(0.002);
  const rel = k.minor ? (k.pc + 3) % 12 : (k.pc + 9) % 12;
  p[key24(k.pc, !!k.minor)] = 0.45 + 0.45 * c;
  p[key24(rel, !k.minor)] += 0.2;
  p[key24((k.pc + 7) % 12, !!k.minor)] += 0.06; p[key24((k.pc + 5) % 12, !!k.minor)] += 0.06;
  const s = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / s);
}

// Хрома (12 сил, до = 0) → вероятности через профили (передаются: keyFromChroma считает свои корреляции)
export function keyProbsFromScores(scores24, beta = 12) { return scores24 ? softmax(scores24, beta) : null; }

// Бас: сила 12 нот в басовой полосе → тоника почти всегда в басу; обе лады одной тоники получают равный вес (лад решают другие признаки)
export function keyProbsFromBass(bass12, { beta = 3 } = {}) {
  if (!bass12) return null;
  const mx = Math.max(...bass12);
  if (!(mx > 0)) return null;
  const v = new Array(24);
  for (let pc = 0; pc < 12; pc++) { const t = bass12[pc] / mx; v[key24(pc, false)] = t; v[key24(pc, true)] = t; }
  return softmax(v, beta);
}

// parts: [{ p: Float64Array|number[24], w }] → { pc, minor, conf (0…1), alt: { pc, minor } | null, probs }
export function fuseKeys(parts) {
  const use = (parts || []).filter((x) => x && x.p && x.w > 0);
  if (!use.length) return null;
  const lg = new Array(24).fill(0);
  for (const { p, w } of use) for (let i = 0; i < 24; i++) lg[i] += w * Math.log(p[i] + EPS);
  const pr = softmax(lg, 1), idx = pr.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
  const top = idx[0][1], sec = idx[1][1], one = (i) => ({ pc: i % 12, minor: i >= 12 });
  return { ...one(top), conf: Math.max(0, Math.min(1, idx[0][0] - idx[1][0])), alt: one(sec), probs: pr };
}
