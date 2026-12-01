// Вид меток разделов песни («Куплет 1», «Припев РУ», «Bridge UZ»), общий для всех песен (слово автора 01.12.2026):
// цвет по языку (RU, EN, UZ, без языка), форма (плашка, контур, заливка, просто цвет) и регистр (КАПС). Хранится в
// settings.secStyle, попадает в резервную копию и синхронизацию. Рисуют метки src/music/lyrics.js (.lsec) и src/ui/pane.css.
export const SEC_LANGS = ['ru', 'en', 'uz', 'no'];
export const SEC_SHAPES = ['tag', 'outline', 'solid', 'plain'];
const HEX = /^#[0-9a-f]{6}$/i;

// Нормальный вид настройки: чужие поля и неверные цвета отбрасываются
export function secStyleOf(settings) {
  const s = (settings && settings.secStyle) || {}, c = s.colors || {};
  const colors = {};
  for (const l of SEC_LANGS) if (typeof c[l] === 'string' && HEX.test(c[l])) colors[l] = c[l].toLowerCase();
  return { shape: SEC_SHAPES.includes(s.shape) ? s.shape : 'tag', caps: s.caps !== false, colors };
}
// Цвет текста на залитой плашке: тёмный на светлом фоне и наоборот
export function onColor(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111111' : '#ffffff';
}
// Применить к документу: свои цвета — переменными на корне, форма и регистр — признаками
export function applySecStyle(settings, de = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!de) return;
  const s = secStyleOf(settings);
  for (const l of SEC_LANGS) {
    const c = s.colors[l];
    if (c) { de.style.setProperty('--sec-' + l, c); de.style.setProperty('--sec-on-' + l, onColor(c)); }
    else { de.style.removeProperty('--sec-' + l); de.style.removeProperty('--sec-on-' + l); }
  }
  if (s.shape === 'tag') de.removeAttribute('data-secshape'); else de.setAttribute('data-secshape', s.shape);
  if (s.caps) de.removeAttribute('data-seccaps'); else de.setAttribute('data-seccaps', 'off');
}
// patch: { shape?, caps?, colors?: { ru: '#rrggbb' | null, … } } — null сбрасывает цвет к умолчанию темы
export function setSecStyle(app, patch) {
  const settings = app.store.state.settings, cur = secStyleOf(settings), colors = { ...cur.colors };
  for (const [l, v] of Object.entries((patch && patch.colors) || {})) { if (!SEC_LANGS.includes(l)) continue; if (v == null) delete colors[l]; else if (HEX.test(v)) colors[l] = v.toLowerCase(); }
  const next = { shape: patch && patch.shape ? patch.shape : cur.shape, caps: patch && 'caps' in patch ? !!patch.caps : cur.caps, colors };
  settings.secStyle = secStyleOf({ secStyle: next });
  app.store.save();
  applySecStyle(settings);
  return settings.secStyle;
}
export function resetSecStyle(app) {
  delete app.store.state.settings.secStyle;
  app.store.save();
  applySecStyle(app.store.state.settings);
}
