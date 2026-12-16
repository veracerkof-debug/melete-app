// Мультитрек: бюджет памяти, выбор слышимых дорожек, закон панорамы — чистые функции, без звука и без DOM.
// Мультитрек — N дорожек одной длины (типично 16, бывает 30+), играющих разом. В памяти дорожка живёт как Int16:
// стерео 5,5 мин на 48 кГц — ≈ 63 МБ, моно — ≈ 32 МБ, моно на половинной частоте — ≈ 16 МБ. 16 дорожек стерео — ≈ 1 ГБ:
// на Android это вылет, поэтому память считается заранее, а не после падения (CLAUDE.md, третий принцип).
// Политика: 1) в памяти только слышимые дорожки (не выключены; при solo — только из solo-набора);
// 2) не помещается — понижаем качество, а не падаем: сначала моно у самых слабых, затем половинная частота у самых
// слабых, и только в самом крайнем случае дорожка не загружается («нет памяти»); 3) наверх всегда идёт честный итог:
// сколько дорожек в полном качестве, сколько понижено, сколько пропущено.

export const MB = 1048576;
// Жёсткий потолок на ВСЮ память дорожек вместе с запасом на раскодирование (МБ) и доля от памяти устройства
export const HARD_MB = 600, FRAC = 0.4, MIN_MB = 120, UNKNOWN_DEVICE_GB = 3;
export const FORMS = ['full', 'mono', 'half']; // от лучшего к худшему
// Запас на раскодирование одной дорожки: decodeAudioData отдаёт float32 стерео — это временная, но настоящая память
export const transientMB = (durSec, sr) => (Math.max(0, durSec) * sr * 8) / MB;

// Размер дорожки в памяти (МБ): ch — каналов у формы «full» (1 или 2); mono/half — один канал; half — вдвое реже
export function partMB(durSec, sr, form = 'full', ch = 2) {
  const d = Math.max(0, +durSec || 0);
  const chans = form === 'full' ? (ch === 1 ? 1 : 2) : 1;
  const div = form === 'half' ? 2 : 1;
  return (d * sr * chans * 2) / div / MB;
}

// Общий бюджет (МБ) на память дорожек: не больше FRAC от памяти устройства и не больше HARD_MB; deviceMemory — как у
// navigator.deviceMemory (ГБ, округлено браузером; нет — берём осторожное UNKNOWN_DEVICE_GB)
export function budgetMB({ deviceMemory, hardMB = HARD_MB, frac = FRAC, minMB = MIN_MB } = {}) {
  const gb = deviceMemory > 0 ? +deviceMemory : UNKNOWN_DEVICE_GB;
  return Math.max(minMB, Math.min(hardMB, Math.round(gb * 1024 * frac)));
}

// Слышимость: выключенная — нет; есть solo-набор — только его члены (несколько solo разом)
export function isAudible(key, mute, solo) {
  if (mute && mute[key]) return false;
  const n = solo ? (solo.size != null ? solo.size : solo.length) : 0;
  if (!n) return true;
  return solo.has ? solo.has(key) : solo.includes(key);
}

// Закон панорамы: g — громкость, pan — −1 (L) … +1 (R). Линейный баланс: в центре обе стороны на g, к краю ослабляется
// противоположная; усиления нет (смесь многих дорожек не должна уходить в потолок). Одинаков в обоих плеерах.
export function panGains(g, pan) {
  const p = Math.max(-1, Math.min(1, +pan || 0)), v = Math.max(0, +g || 0);
  return [v * Math.min(1, 1 - p), v * Math.min(1, 1 + p)];
}

// Приоритет дорожки при нехватке памяти: чем громче и сильнее по уровню, тем важнее; слабые понижаем первыми
export const priority = (level, gain) => (level == null ? 0.5 : Math.max(0, +level)) * Math.max(0.05, +gain || 0);

// План загрузки. tracks: [{ key, dur, sr, ch (1|2, по умолчанию 2), mono (подсказка: клик/гид — держать моно),
// prio, audible }]; pinned: { key: форма } — дорожки, уже стоящие в памяти (их форма не меняется, место занято).
// → { forms: { key: 'full'|'mono'|'half'|'skip'|null }, usedMB, budgetMB, audible, full, reduced, skipped }
// null — дорожка не слышна, в память не нужна.
export function planMix({ tracks, budgetMB: budget, pinned = {} }) {
  const forms = {}, cost = (t, f) => partMB(t.dur, t.sr, f, t.ch || 2);
  const list = [];
  let used = 0;
  for (const t of tracks) {
    if (!t.audible) { forms[t.key] = null; continue; }
    if (pinned[t.key]) { forms[t.key] = pinned[t.key]; used += cost(t, pinned[t.key]); continue; }
    const start = t.mono || t.ch === 1 ? 'mono' : 'full';
    forms[t.key] = start; used += cost(t, start); list.push(t);
  }
  const byWeak = (a, b) => (a.prio ?? 0.5) - (b.prio ?? 0.5);
  // фаза 1: стерео → моно, самые слабые первыми; фаза 2: моно → половинная частота, снова слабые первыми;
  // фаза 3: крайний случай — самую слабую не грузим
  const step = (from, to) => {
    for (const t of list.slice().sort(byWeak)) {
      if (used <= budget) return;
      if (forms[t.key] !== from) continue;
      used += cost(t, to) - cost(t, from); forms[t.key] = to;
    }
  };
  step('full', 'mono');
  step('mono', 'half');
  if (used > budget) {
    for (const t of list.slice().sort(byWeak)) {
      if (used <= budget) break;
      used -= cost(t, forms[t.key]); forms[t.key] = 'skip';
    }
  }
  let audible = 0, full = 0, reduced = 0, skipped = 0;
  for (const t of tracks) {
    const f = forms[t.key];
    if (f == null) continue;
    audible++;
    if (f === 'skip') skipped++;
    else if (f === 'full' || (f === 'mono' && (t.mono || t.ch === 1))) full++; // моно по природе — не понижение
    else reduced++;
  }
  return { forms, usedMB: used, budgetMB: budget, audible, full, reduced, skipped };
}

// Что освободить, чтобы поместить needMB: выключенные в памяти, давно выключенные — первыми.
// held: [{ key, mb, since }] (since — когда выключена, мс) → ключи на освобождение (порядок: сначала самые давние)
export function pickRelease(held, needMB, freeMB) {
  const out = [];
  let free = freeMB;
  for (const h of held.slice().sort((a, b) => a.since - b.since)) {
    if (free >= needMB) break;
    out.push(h.key); free += h.mb;
  }
  return out; // не хватило и после всех — вернём всё, что можно: решает вызывающий по остатку
}
