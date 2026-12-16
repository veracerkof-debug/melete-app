// Лики (слово автора 01.12.2026): готовые упражнения для гитары, отдельно от теории. Чистые функции без DOM и звука.
// Три вида, как их разбирают гитарные школы: «паук» (хроматика, перестановки пальцев 1-2-3-4 по всем струнам), секвенции
// (повторение рисунка по ступеням гаммы: по четыре, по три, терциями, квартами…, вверх и вниз) и арпеджио (звуки аккорда ступени).
// Ноты считаются в «коробке» из пяти ладов; результат — список событий { s (струна 6…1), f (лад), m (MIDI), fing? (палец) }.
export const OPEN = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4: струны 6…1
export const STRINGS = 6;
export const SCALES_USED = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10], pmin: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10] };
export const SCALE_IDS = Object.keys(SCALES_USED);
export const MAX_POS = 12;

// «Паук»: порядок пальцев (цифры 1–4 = пальцы на четырёх ладах подряд)
export const SPIDER = ['1234', '1243', '1324', '1342', '1423', '1432', '4321', '2143'];

// Секвенции: смещения внутри группы относительно ступени; группа сдвигается на ступень вверх, потом вниз
export const SEQS = [
  { id: 'four', offs: [0, 1, 2, 3] },        // 1-2-3-4, 2-3-4-5…
  { id: 'three', offs: [0, 1, 2] },          // 1-2-3, 2-3-4…
  { id: 'third', offs: [0, 2] },             // терции 1-3, 2-4…
  { id: 'fourth', offs: [0, 3] },            // кварты 1-4, 2-5…
  { id: 'p1324', offs: [0, 2, 1, 3] },       // 1-3-2-4
  { id: 'p1232', offs: [0, 1, 2, 1] },       // 1-2-3-2
  { id: 'p1231', offs: [0, 1, 2, 0] },       // 1-2-3-1
  { id: 'p1423', offs: [0, 3, 1, 2] },       // 1-4-2-3
];
// Арпеджио аккорда ступени: порядок звуков по номерам тонов аккорда (0 — основной тон, 1 — терция, 2 — квинта, 3 — септима)
export const ARPS = [
  { id: 'updown', order: null },
  { id: 'up', order: 'up' },
  { id: 'p1353', order: [0, 1, 2, 1] },
  { id: 'p1325', order: [0, 2, 1, 2] },
];

const clampPos = (p) => Math.max(0, Math.min(MAX_POS, p | 0));
// Лад, с которого по умолчанию стоит «коробка» гаммы от тоники root (pc, 0 = до): основной тон на шестой струне — на втором ладу коробки
export function defaultPos(root) { const r = (((root - 4) % 12) + 12) % 12; return clampPos(r === 0 ? 0 : Math.max(0, r - 1)); }

// Звуки «коробки»: гамма type от root в ладах pos…pos+4, по возрастанию высоты, без повторов высоты
export function boxNotes(root, type, pos) {
  const iv = SCALES_USED[type] || SCALES_USED.major, pcs = new Set(iv.map((x) => (root + x) % 12)), p0 = clampPos(pos), out = [], seen = new Set();
  for (let s = 0; s < STRINGS; s++) for (let f = p0; f <= p0 + 4; f++) {
    const m = OPEN[s] + f;
    if (!pcs.has(m % 12) || seen.has(m)) continue;
    seen.add(m);
    out.push({ s: STRINGS - s, f, m, rel: ((m - root) % 12 + 12) % 12 });
  }
  return out.sort((a, b) => a.m - b.m || b.s - a.s);
}

// Секвенция по звукам коробки: вверх группами, затем вниз
export function sequence(notes, offs) {
  const n = notes.length, top = Math.max(...offs), ev = [];
  if (n <= top) return ev;
  for (let i = 0; i + top < n; i++) offs.forEach((o) => ev.push(notes[i + o]));
  for (let i = n - 1; i - top >= 0; i--) offs.forEach((o) => ev.push(notes[i - o]));
  return ev;
}

// Тоны диатонического аккорда ступени deg (0…) в гамме: основной тон, терция, квинта (и септима) — pc
export function chordTones(root, type, deg, sevenths = false) {
  const iv = SCALES_USED[type] || SCALES_USED.major, n = iv.length, at = (k) => (root + iv[(deg + k) % n]) % 12;
  const steps = n === 7 ? [0, 2, 4, 6] : [0, 1, 2, 3]; // у пентатоник — подряд идущие звуки
  return steps.slice(0, sevenths ? 4 : 3).map((k) => at(k));
}

// Арпеджио в коробке: звуки аккорда по возрастанию; order null — вверх и вниз, 'up' — только вверх, массив — рисунок по тонам
export function arpeggio(notes, tones, order) {
  const pool = notes.filter((x) => tones.includes(x.m % 12));
  if (pool.length < 3) return [];
  if (order === 'up') return pool;
  if (!order) return pool.concat(pool.slice(0, -1).reverse());
  const ev = [], n = pool.length;
  for (let i = 0; i + 2 < n; i++) for (const k of order) { const c = pool[i + k]; if (c) ev.push(c); }
  for (let i = n - 1; i - 2 >= 0; i--) for (const k of order) { const c = pool[i - k]; if (c) ev.push(c); }
  return ev;
}

// «Паук»: на каждой из шести струн четыре лада pos…pos+3 в порядке пальцев perm; вверх по струнам (6→1) и обратно
export function spider(perm, pos) {
  const p0 = Math.max(1, clampPos(pos)), digits = String(perm).split('').map(Number), ev = [];
  const one = (s) => digits.forEach((d) => ev.push({ s: STRINGS - s, f: p0 + d - 1, m: OPEN[s] + p0 + d - 1, fing: d }));
  for (let s = 0; s < STRINGS; s++) one(s);
  for (let s = STRINGS - 1; s >= 0; s--) one(s);
  return ev;
}

// Собрать лик: cat — 'spider' | 'seq' | 'arp'; o — { perm, id, root, type, pos, deg, sev }
export function buildLick(cat, o = {}) {
  const root = o.root || 0, type = SCALES_USED[o.type] ? o.type : 'major', pos = o.pos == null ? defaultPos(root) : clampPos(o.pos);
  if (cat === 'spider') return spider(o.perm || SPIDER[0], o.pos == null ? 5 : pos);
  const box = boxNotes(root, type, pos);
  if (cat === 'arp') { const a = ARPS.find((x) => x.id === o.id) || ARPS[0]; return arpeggio(box, chordTones(root, type, o.deg || 0, !!o.sev), a.order); }
  const q = SEQS.find((x) => x.id === o.id) || SEQS[0];
  return sequence(box, q.offs);
}
