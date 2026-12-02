# Кромка по обоям («Преломление кромки») — в архиве

**Решение автора 02.12.2026:** кромка не заработала как задумано (после дня попыток: SVG-преломление тормозило на Honor, печёные кольца
отставали от пальца). Тема отложена надолго; вернуться — только по слову автора.

Что осталось в коде (всё выключено, `src/core/settings.js: RIM_ON = false`, раздел скрыт в `panel.js`):
- движок колец: `src/ui/liquidglass.js`, `ringmath.js`, `ringworker.js`, `ringstore.js`, `glassutil.js`, `glassload.js`; тесты на месте;
- настройки `glassRefract`, `glassRefStrength`, строки i18n `glassr.*`.
Что работает и без кромки: CSS-объём стекла (`glass-volume.css`), шторки, плитки, обои.

Вернуть: `RIM_ON = true`. Исследования и опыт — `docs/glass/00–07`, `docs/tech/performance.md`.
