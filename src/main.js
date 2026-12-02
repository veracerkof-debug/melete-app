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
import './styles/glass-lens.css';
import './styles/glass-touch.css';
import './styles/glass-controls.css';
import './styles/glass-type.css';
import './ui/liquidglass.js';
import './ui/glasstouch.js';
import './ui/glasscontrols.js';

// Слабый телефон (≤ 4 ГБ памяти): без размытия под панелями и без вечного вращения камня — меньше работы видеочипу (подвисания кадров до 2–3 с в отчёте 28.11.2026)
try { if (navigator.deviceMemory && navigator.deviceMemory <= 4) document.documentElement.classList.add('lite'); } catch { /* */ }
installDesk(); // режим компьютера (html.desk) — до первой отрисовки
// язык интерфейса — до первой отрисовки (без мелькания русского)
loadLang(guessLang()).finally(() => boot(document.getElementById('app')));
