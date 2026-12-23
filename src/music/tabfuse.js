// Взгляд на гриф → цены мест ноты: высоту даёт звук, а на какой струне она взята, подсказывают пальцы. Каждому кадру видео
// (core/videolook.js) — где кончики пальцев на грифе; место ноты (струна, лад) тем дешевле, чем ближе к нему палец.
// Выбор места по всей партии — music/tabfinger.js (evidence): звук, картинка и удобство руки складываются.
// Чистые функции, без DOM (tests/tabfuse.test.js).
import { locate } from './fretboard.js';
import { frettingHand, bassAtA } from './fingering.js';

const TIPS = [[8, 7], [12, 11], [16, 15], [20, 19]], PAD = 0.22; // точка нажатия — как в fingering.js
const CAP = 4, OPEN_COST = 1.6, WEIGHT = 2.2, BACK = 0.35; // палец дальше — всё равно «не здесь»; открытая струна пальца не требует; WEIGHT — вес картинки против удобства руки
const SIG_POS = 0.6, SIG_ROW = 0.7; // погрешность камеры: доля лада и доля промежутка между струнами

// Кадр: гриф (detectFretboard) и руки (21 точка в пикселях того же кадра) → { tips: [{ pos, row }], barre, side } или null.
// row — номер струны от края A, side — басы у края A (true), у края B (false), не понять (null)
export function lookOf(fb, hands) {
  if (!fb || !fb.ok) return null;
  const lm = frettingHand(fb, hands);
  if (!lm) return null;
  const on = (L) => L && L.row > -0.8 && L.row < 5.8 && L.pos > -3 && L.pos < 22;
  const tips = TIPS.map(([t, d]) => locate(fb, lm[t].x + PAD * (lm[d].x - lm[t].x), lm[t].y + PAD * (lm[d].y - lm[t].y))).filter(on).map((L) => ({ pos: L.pos, row: L.row }));
  if (!tips.length) return null;
  const ix = [8, 7, 6].map((i) => locate(fb, lm[i].x, lm[i].y)).filter(on);
  let barre = null;
  if (ix.length === 3) {
    const rs = ix.map((L) => L.row), ps = ix.map((L) => L.pos);
    if (Math.max(...rs) - Math.min(...rs) >= 1.6 && Math.max(...ps) - Math.min(...ps) < 0.9) barre = { pos: (ps[0] + ps[1] + ps[2]) / 3, from: Math.min(...rs), to: Math.max(...rs) };
  }
  return { tips, barre, side: bassAtA(fb, lm) };
}

// Цена места: струна s (0 — толстая), лад f при басах у края A (bassA), сдвиге номеров ладов shift и струн off
export function placeCost(look, s, f, bassA, shift = 0, off = 0) {
  if (f <= 0) return OPEN_COST;
  const row = (bassA ? s : 5 - s) + off, want = f - shift - BACK;
  let best = CAP;
  for (const t of look.tips) best = Math.min(best, (((t.pos - want) / SIG_POS) ** 2 + ((t.row - row) / SIG_ROW) ** 2) / 2);
  const b = look.barre;
  if (b && row > b.from - 0.6 && row < b.to + 0.6) best = Math.min(best, ((b.pos - want) / SIG_POS) ** 2 / 2);
  return best;
}

// Все ноты сразу: notes — [{ m }], looks — взгляд на каждую или null, sound — цены по звуку или null.
// Сторона басов — большинством кадров; номера ладов могут быть сдвинуты (вместо порожка найден край колков — так было на
// живом видео), а сетка струн — лечь чуть в сторону: берётся поправка, при которой пальцы и ноты сходятся лучше всего.
// → { costs: [цены 6 струн | null], bassA, shift, off, seen }
export function lookCosts(notes, looks, tuning, { sound = null, maxFret = 19 } = {}) {
  const has = looks.filter(Boolean).length;
  if (!has) return { costs: notes.map(() => null), bassA: true, shift: 0, off: 0, seen: 0 };
  let vote = 0;
  looks.forEach((l) => { if (l && l.side != null) vote += l.side ? 1 : -1; });
  const row = (n, l, bassA, shift, off) => tuning.map((o, s) => { const f = n.m - o; return f < 0 || f > maxFret ? CAP : placeCost(l, s, f, bassA, shift, off); });
  // без пальцев на виду (струны открыты) сдвиг не узнать — такие ноты вносят поровну в любой вариант
  const total = (bassA, shift, off) => {
    let sum = 0;
    notes.forEach((n, i) => { if (looks[i]) { const c = row(n, looks[i], bassA, shift, off), a = sound && sound[i]; sum += Math.min(...c.map((v, s) => v + (a ? a[s] : 0))); } });
    return sum / has;
  };
  let best = null;
  for (const bassA of vote ? [vote > 0] : [true, false]) for (const shift of [0, -1, 1, -2, 2, -3, 3]) for (const off of [0, -0.5, 0.5, -1, 1]) {
    const c = total(bassA, shift, off) + Math.abs(shift) * 0.08 + (shift ? 0.15 : 0) + Math.abs(off) * 0.12;
    if (!best || c < best.c - 1e-9) best = { c, bassA, shift, off };
  }
  return { costs: notes.map((n, i) => (looks[i] ? row(n, looks[i], best.bassA, best.shift, best.off).map((v) => v * WEIGHT) : null)), bassA: best.bassA, shift: best.shift, off: best.off, seen: has / notes.length };
}

// Сложить цены по звуку и по картинке (любой может не быть)
export const addCosts = (a, b) => a.map((x, i) => (x && b[i] ? x.map((v, s) => v + b[i][s]) : x || b[i] || null));
