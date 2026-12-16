import './core/polyfills.js'; // запасные методы для старых WebView — первыми
import './styles/tokens.css';
import './styles/base.css';
// Стили сессии — до стилей модулей, как в прототипе: правила окон модулей уточняют общие правила сессии
import './ui/session.css';
import { boot } from './core/index.js';
import { loadLang, guessLang } from './i18n/index.js';
import { installDesk } from './ui/desk.js';
import './styles/desk.css';
import './styles/desk-shell.css';
import './styles/desk-songs.css';
import './styles/desk-tools.css';
import './styles/devices.css';
import './styles/setlists.css';
import './styles/songlib.css';
import './styles/bigview.css';
// Движение (переходы, отклик) — после стилей экранов, чтобы перекрыть их старые анимации
import './styles/motion.css';
// «Минимал» (эксперимент) — последним: перекрывает обычные стили только при data-style="mono"
import './styles/mono.css';
// «Жидкое стекло» (settings.glass → html[data-glass]) — после всех стилей: перекрывает панели только при включении
import './styles/glass.css';
import './styles/glass-shell.css';
import './styles/glass-session.css';
import './styles/glass-tools.css';
import './styles/glass-shine.css';
import './styles/glass-touch.css';
import './styles/glass-controls.css';
import './styles/glass-type.css';
import './styles/glass-volume.css';
import './styles/glass-sheet.css'; // шторки и поля: плотные, фон за ними затемнён и размыт (после остальных glass-*)
import './styles/glass-polish.css'; // доводка 02.12 ночь: облегчённые кромки карточек, подписи-статусы (последним среди glass-*)
import './ui/liquidglass.js';
import './ui/glasstouch.js';
import './ui/glasscontrols.js';
import './ui/glassload.js'; // журнал нагрузки стекла (раз в минуту на экране, только при включённом стекле)

// Слабый телефон (≤ 4 ГБ памяти): без размытия под панелями и без вечного вращения камня — меньше работы видеочипу (подвисания кадров до 2–3 с в отчёте 28.11.2026)
// Chrome округляет deviceMemory вниз до степени двойки (6 ГБ → 4), поэтому «слабый» — ≤ 2 ГБ, либо ≤ 4 ГБ и ≤ 4 ядер (иначе обычные телефоны на 6–8 ГБ лишались размытия и стекла)
try { const m = navigator.deviceMemory, c = navigator.hardwareConcurrency || 8; if (m && (m <= 2 || (m <= 4 && c <= 4))) document.documentElement.classList.add('lite'); } catch { /* */ }
installDesk(); // режим компьютера (html.desk) — до первой отрисовки
// язык интерфейса — до первой отрисовки (без мелькания русского)
loadLang(guessLang()).finally(() => boot(document.getElementById('app')));
