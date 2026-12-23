// Аппликатура для табулатуры: ноты партии → струна и лад каждой ноты. Как гитарист выбирает позицию: созвучие —
// разные струны, растяжка руки не больше 4–5 ладов, рука меньше ездит по грифу, низкие позиции и открытые струны
// удобнее. Перебор вариантов каждого созвучия + путь наименьшей цены (Витерби) по всей партии. Чистые функции
// (tests/tabfinger.test.js). Строй — MIDI-номера от толстой струны к тонкой.

import { TUNINGS as CATALOG } from './tuning.js';
import { parseN } from './notes.js';

export const TUNINGS = {
  guitar: [40, 45, 50, 55, 59, 64], // E A D G B E
  bass: [28, 33, 38, 43], // E A D G
  bass5: [23, 28, 33, 38, 43], // B E A D G
};
const MAX_FRET = 19, MAX_SPAN = 4, CAND = 48;

// Варианты созвучия (высоты по убыванию): [{ pos: [{ s, f }], cost }], s — номер струны с толстой (0)
// ev[i][s] — цена места ноты i на струне s по звуку (0 — модель уверена), нет — выбирает только удобство руки
function voicings(ms, tuning, maxFret, ev = null) {
  const out = [], used = new Array(tuning.length).fill(false), cur = [];
  const go = (i) => {
    if (out.length > 400) return;
    if (i === ms.length) {
      const fr = cur.filter((x) => x.f > 0).map((x) => x.f);
      const lo = fr.length ? Math.min(...fr) : 0, hi = fr.length ? Math.max(...fr) : 0, span = hi - lo;
      if (span > MAX_SPAN + 1) return;
      const cost = span * 0.6 + (span > MAX_SPAN ? 4 : 0) + (fr.length ? (lo + hi) / 2 : 0) * 0.08 - (cur.length - fr.length) * 0.15
        + (ev ? cur.reduce((a, x, k) => a + (ev[k] ? ev[k][x.s] : 0), 0) : 0);
      out.push({ pos: cur.map((x) => ({ ...x })), cost, at: fr.length ? (lo + hi) / 2 : null });
      return;
    }
    for (let s = 0; s < tuning.length; s++) {
      const f = ms[i] - tuning[s];
      if (used[s] || f < 0 || f > maxFret) continue;
      used[s] = true; cur.push({ s, f });
      go(i + 1);
      used[s] = false; cur.pop();
    }
  };
  go(0);
  return out.sort((a, b) => a.cost - b.cost).slice(0, CAND);
}

// notes — [{ t, d, m }] (время в любых единицах, созвучие — одинаковое t) → массив той же длины: { s, f } или null
// (нота вне грифа или лишняя в созвучии — без табулатуры). s здесь — номер струны с ТОНКОЙ (1), как в MusicXML.
// evidence — [цены по струнам с толстой | null] на каждую ноту (music/tabsound.js): что слышно о струне.
export function fretNotes(notes, tuning = TUNINGS.guitar, { maxFret = MAX_FRET, evidence = null } = {}) {
  const idx = notes.map((n, i) => i).sort((a, b) => notes[a].t - notes[b].t || notes[b].m - notes[a].m);
  const groups = [];
  for (const i of idx) { const g = groups[groups.length - 1]; if (g && Math.abs(notes[g[0]].t - notes[i].t) < 1e-6) g.push(i); else groups.push([i]); }
  const res = new Array(notes.length).fill(null);
  if (!groups.length) return res;
  // в созвучии не больше нот, чем струн; ноты вне грифа — без табулатуры
  const lo = tuning[0], hi = tuning[tuning.length - 1] + maxFret;
  const G = groups.map((g) => { const ok = g.filter((i) => notes[i].m >= lo && notes[i].m <= hi); return ok.slice(0, tuning.length); });
  const C = G.map((g) => {
    if (!g.length) return [{ pos: [], cost: 0, at: null }];
    const vo = (h) => voicings(h.map((i) => notes[i].m), tuning, maxFret, evidence && h.map((i) => evidence[i]));
    let v = vo(g);
    for (let k = g.length - 1; !v.length && k > 0; k--) v = vo(g.slice(0, k)); // не берётся целиком — верхние ноты
    return v.length ? v : [{ pos: [], cost: 0, at: null }];
  });
  // Витерби: цена перехода — сдвиг руки (середина позиции) между соседними созвучиями с прижатыми нотами
  const move = (a, b) => (a.at == null || b.at == null ? 0 : Math.abs(a.at - b.at) * 0.5 + (Math.abs(a.at - b.at) > 4 ? 1.5 : 0));
  let cost = C[0].map((c) => c.cost), back = [];
  const lastAt = C[0].map((c) => c.at);
  for (let k = 1; k < C.length; k++) {
    const nc = [], nb = [], nat = [];
    for (const c of C[k]) {
      let best = Infinity, bj = 0;
      for (let j = 0; j < C[k - 1].length; j++) {
        const prev = { at: lastAt[j] }, x = cost[j] + move(prev, c);
        if (x < best) { best = x; bj = j; }
      }
      nc.push(best + c.cost); nb.push(bj); nat.push(c.at ?? lastAt[bj]); // открытые струны руку не двигают
    }
    back.push(nb); cost = nc; lastAt.length = 0; lastAt.push(...nat);
  }
  let j = cost.indexOf(Math.min(...cost));
  for (let k = C.length - 1; k >= 0; k--) {
    const c = C[k][j], g = G[k];
    c.pos.forEach((p, q) => { res[g[q]] = { s: tuning.length - p.s, f: p.f }; });
    if (k > 0) j = back[k - 1][j];
  }
  return res;
}

// Строи для автоопределения (19.12.2026, слово автора: у «Drop C» ноты ниже ми и раньше выпадали из табов): из каталога тюнера
// (music/tuning.js), шесть струн для гитары и четыре–пять для баса. prior — цена «необычности»: при равных условиях берётся стандартный
const prior = { g_std: 0, g_dropd: 1, g_half: 1, g_dstd: 1.5, g_dropc: 2.2, g_dadgad: 3, g_openg: 3.2, g_opend: 3.2, g_opene: 3.4, b4: 0, b4dd: 1, b4half: 1, b5: 0.5 };
const fromCatalog = (group, ids) => { const g = CATALOG.find((x) => x[0] === group); return ids.map((id) => { const e = g && g[1].find((r) => r[0] === id); return e ? { id, tuning: e[1].split(' ').map(parseN), prior: prior[id] ?? 3 } : null; }).filter(Boolean); };
export const GUITAR_TUNINGS = fromCatalog('guitar', ['g_std', 'g_dropd', 'g_half', 'g_dstd', 'g_dropc', 'g_dadgad', 'g_openg', 'g_opend', 'g_opene']);
export const BASS_TUNINGS = fromCatalog('bass', ['b4', 'b4dd', 'b4half', 'b5']);

// Подбор строя по нотам партии: сколько нот не берётся на грифе (сильно), необычность строя (слегка), нота на нижней открытой струне
// выгодна (риффы «на открытой» — признак Drop-строя). Стандартный строй остаётся, пока почти всё в него помещается.
export function detectTuning(notes, list = GUITAR_TUNINGS, { maxFret = MAX_FRET } = {}) {
  const ms = notes.map((n) => n.m).filter((m) => Number.isFinite(m));
  if (!ms.length) return list[0];
  const N = ms.length;
  let best = list[0], bestCost = Infinity;
  for (const c of list) {
    const lo = Math.min(...c.tuning), hi = Math.max(...c.tuning) + maxFret;
    const bad = ms.filter((m) => m < lo || m > hi).length / N;
    const hits = ms.filter((m) => m === lo).length, openLow = hits >= 3 ? hits / N : 0; // одна-две ноты — не признак строя
    const cost = bad * 100 + c.prior - Math.min(openLow, 0.3) * 6;
    if (cost < bestCost - 1e-9) { bestCost = cost; best = c; }
  }
  return best;
}

// Строй для партии: гитара — подбирается по нотам (не нашёлся — стандартный); бас — 4 или 5 струн, Drop D и полтона вниз по нотам.
// own — строй, заданный человеком (MIDI от толстой струны к тонкой): берётся как есть
export function tuningFor(kind, notes, own = null) {
  if (Array.isArray(own) && own.length >= 4 && own.every(Number.isFinite)) return own;
  if (kind !== 'bass') return detectTuning(notes, GUITAR_TUNINGS).tuning;
  return detectTuning(notes, BASS_TUNINGS).tuning;
}
