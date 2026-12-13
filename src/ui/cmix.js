// color-mix() с запасным цветом для старых WebView (Chromium < 111; граница поддержки — 80, docs/tech/platforms.md).
// Стили (.css) получают запас при сборке (build/colormix.js); цвета, собираемые в JS, — здесь.
// Нет окружения браузера (тесты в Node) — считается, что color-mix есть: строки те же, что и раньше.
const ok = (() => { try { return typeof CSS === 'undefined' || !CSS.supports || CSS.supports('color', 'color-mix(in srgb, red, blue)'); } catch { return true; } })();
export const COLOR_MIX = ok;
// a pa% + b: пока color-mix нет — доминирующий цвет (pa ≥ 50 — a, иначе b)
export const cmix = (a, pa, b) => (ok ? 'color-mix(in srgb,' + a + ' ' + pa + '%,' + b + ')' : pa >= 50 ? a : b);
