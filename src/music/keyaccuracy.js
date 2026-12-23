// Замер точности автоопределения тональности на собственных записях человека (19.12.2026): тональность записи (rec.ana) сравнивается
// с тональностью песни, к которой запись привязана (song.key), — человек её ставил сам или правил. Чистые функции, без DOM.
// Оговорка: у песни тональность могла прийти и из самого разбора, а запись может звучать в другой тональности, чем записано в песне —
// поэтому счёт ориентировочный; ошибки делятся на «родственные» (относительная, параллельная, квинта) и «чужие».

// auto, truth — { pc, minor } → 'exact' | 'relative' (мажор ↔ минор с общим ключом) | 'parallel' (одна тоника, другой лад) | 'fifth' (соседняя по кругу квинт, тот же лад) | 'other'
export function compareKeys(auto, truth) {
  if (!auto || !truth || auto.pc == null || truth.pc == null) return null;
  const a = { pc: ((auto.pc % 12) + 12) % 12, minor: !!auto.minor }, b = { pc: ((truth.pc % 12) + 12) % 12, minor: !!truth.minor };
  if (a.pc === b.pc && a.minor === b.minor) return 'exact';
  if (a.minor !== b.minor) {
    const rel = b.minor ? (b.pc + 3) % 12 : (b.pc + 9) % 12; // относительная к truth
    if (a.pc === rel) return 'relative';
    if (a.pc === b.pc) return 'parallel';
    return 'other';
  }
  const d = (a.pc - b.pc + 12) % 12;
  return d === 7 || d === 5 ? 'fifth' : 'other';
}

// pairs: [{ auto, truth, name }] → { n, exact, relative, parallel, fifth, other, share (доля точных 0…1), bad: [{ name, auto, truth, how }] }
export function keyAccuracy(pairs) {
  const out = { n: 0, exact: 0, relative: 0, parallel: 0, fifth: 0, other: 0, share: 0, bad: [] };
  for (const p of pairs || []) {
    const how = compareKeys(p.auto, p.truth);
    if (!how) continue;
    out.n++; out[how]++;
    if (how !== 'exact') out.bad.push({ name: p.name || '', auto: p.auto, truth: p.truth, how });
  }
  out.share = out.n ? out.exact / out.n : 0;
  return out;
}
