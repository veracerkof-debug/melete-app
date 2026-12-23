// Табы из записи: ноты, снятые со звука (секунды записи), что слышно о струнах (music/tabsound.js) и видно на грифе
// (music/tabfuse.js) → партия «С игры» (music/livescore.js): открывается, правится и сохраняется как сыгранная вживую.
// У каждой ноты at — её место в записи: лента табов поверх видео (laneNotes). Чистые функции (tests/tabrec.test.js).
import { newPart, quantize, tabOf } from './livescore.js';
import { beatMap, fitOffset } from './quantize.js';
import { fretNotes, detectTuning } from './tabfinger.js';
import { GHOST, OPEN, soundCosts } from './tabsound.js';
import { lookCosts, addCosts } from './tabfuse.js';

// Ноты, которые снял Basic Pitch: лишнее — прочь (вне гитары; высоту, которой модель не слышит; тихие короткие призвуки)
export function cleanNotes(raw, heard = null) {
  const keep = raw.map((n, i) => n.d > 0 && n.m >= 36 && n.m <= 88 && !(heard && heard[i] && heard[i].z < GHOST) && !(n.d < 0.06 && n.v < 0.3));
  return { notes: raw.filter((n, i) => keep[i]), heard: heard ? heard.filter((h, i) => keep[i]) : null };
}

// raw — [{ t, d, m, v }] (с), heard, looks — по нотам (или null), ana — разбор записи (rec.ana), tempo — { bpm }.
// → { part, seen, shift, off, tuning }
export function tabPart({ raw, heard = null, looks = null, ana = null, tempo = null, key = null }) {
  const bpm = (ana && ana.bpm) || (tempo && tempo.bpm) || 100, num = (ana && ana.bpb) || 4;
  const beats = ana && ana.beats && ana.beats.length >= 4;
  const map = beats ? beatMap(ana.beats, bpm, { downbeats: ana.downbeats, bpb: num }) : beatMap(null, bpm, { offset: raw.length ? fitOffset(raw.map((n) => n.t), 60 / bpm) : 0 });
  const B = Math.round(map.bpm || bpm), spb = 60 / B;
  // партия начинается с такта первой ноты: пустое вступление записи в нотах не нужно
  const first = raw.length ? Math.floor(Math.min(...raw.map((n) => map.toBeat(n.t))) / num + 0.05) * num : 0;
  const { tuning } = detectTuning(raw);
  const part = newPart({ inst: 'guitar', tuning, bpm: B, num, mono: false, ...(key || (ana && ana.pc != null) ? { key: key || { pc: ana.pc, minor: !!ana.minor } } : {}),
    raw: raw.map((n) => { const b0 = map.toBeat(n.t) - first, b1 = map.toBeat(n.t + n.d) - first; return { t: Math.max(0, b0 * spb), d: Math.max(0.03, (b1 - b0) * spb), m: n.m, v: n.v, at: Math.round(n.t * 1000) / 1000, ad: Math.round(n.d * 1000) / 1000 }; }) });
  // аппликатура — по нотам на сетке: одновременные ложатся на разные струны
  const q = quantize(part), pick = (a) => q.map((n) => (a ? a[n.i] : null));
  const same = tuning.length === 6 && Math.max(...tuning.map((m, s) => Math.abs(m - OPEN[s]))) <= 2; // модель училась на обычном строе
  const snd = heard && same ? soundCosts(pick(heard).map((h) => h || null)) : q.map(() => null);
  const eye = looks ? lookCosts(q, pick(looks), tuning, { sound: snd }) : { costs: q.map(() => null), seen: 0, shift: 0, off: 0 };
  // пальцы видны — звуку веры вдвое меньше: на электрогитаре модель ошибается, а картинка — нет (замер — docs/tabcam.md)
  const tab = fretNotes(q, tuning, { evidence: addCosts(snd.map((c, i) => (c && eye.costs[i] ? c.map((v) => v / 2) : c)), eye.costs) });
  q.forEach((n, k) => { if (tab[k]) { part.raw[n.i].s = tab[k].s; part.raw[n.i].f = tab[k].f; } });
  return { part, seen: eye.seen, shift: eye.shift, off: eye.off, tuning };
}

// Лента: ноты партии по времени записи — [{ at, d, s (1 — тонкая), f }]. Добавленные руками места в записи не имеют
export function laneNotes(part) {
  const q = quantize(part), tab = tabOf(part, q);
  return q.map((n, k) => { const r = part.raw[n.i]; return r.at == null || !tab[k] ? null : { at: r.at, d: r.ad || r.d, s: tab[k].s, f: tab[k].f }; }).filter(Boolean).sort((a, b) => a.at - b.at);
}
