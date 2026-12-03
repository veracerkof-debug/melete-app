// Мультитрек в списке медиатеки (слово автора 03.12.2026): не обычное аудио, а своя категория — свой цвет, значок и «стопка дорожек».
// Чистая логика без DOM (tests/mtlist.test.js): строка набора → число дорожек, полоски классов, подпись.
import { clsOf } from './mtmix.js';

export const STRIPES = 6; // сколько полосок в миниатюре
export const isMtMain = (x) => !!(x && x.mt && !x.stem);
const level = (r) => { // 0,35…1 по среднему пику дорожки; нет волны — полная высота
  const pk = r && r.peaks;
  if (!pk || !pk.length) return 1;
  let s = 0, n = 0;
  for (let i = 0; i < pk.length; i++) { const v = +pk[i]; if (v >= 0) { s += Math.min(1, v); n++; } }
  return n ? Math.max(0.35, Math.min(1, (s / n) * 2.4)) : 1;
};
// tracks — записи-дорожки набора (stem.mode === 'mt'); → { n, stripes: [{ cls, l }], more }
export function mtInfo(main, tracks) {
  const rows = (tracks || []).filter((r) => r && r.stem && r.stem.mode === 'mt').sort((a, b) => (a.stem.order || 0) - (b.stem.order || 0));
  const n = rows.length || (main && main.mt && +main.mt.n) || 0;
  const stripes = rows.slice(0, STRIPES).map((r) => ({ cls: clsOf(r), l: Math.round(level(r) * 100) }));
  return { n, stripes, more: Math.max(0, n - stripes.length) };
}
// «Мультитрек · 16 дорожек»; t и tn — функции перевода модуля
export const mtLabel = (n, t, tn) => t('mt.kind') + (n ? ' · ' + tn('stemsN', n) : '');
// Строка сведений: подпись, длительность, темп, размер, песни — пустое отбрасывается
export const mtSub = (main, n, t, tn, extra = []) => [mtLabel(n, t, tn), ...extra].filter(Boolean).join(' · ');
