// Объединённые инструменты (слово автора 21.11.2026, docs/tool-merge.md, путь «А»): модули остаются отдельными (свои данные, ключи, тесты),
// а для человека — один инструмент: одна плитка в «Инструментах» и «Быстром доступе», один значок в занятии, внутри окна — переключатель отделов.
// Группа задаётся полем `group` в meta модуля (id группы = id главного модуля: ear, studio, theory, glider).
import { t } from '../i18n/index.js';
import { modules, moduleById } from '../modules/index.js';
import { isOn } from './settings.js';
import { moduleName } from './modules.js';
import { EXTRA_MODULES } from './tiers.js';

// Редко нужные во время занятия (слово автора 30.11.2026): не на виду — в «Ещё» под «Редко нужные», на вкладке «Инструменты» — среди убранных (возвращаются кнопкой там же)
export const RARE_TOOLS = ['glider', 'convert'];
// Слабое устройство (core/devmode.js, слово автора 13.12.2026): пока человек не расставлял плитки сам, дополнительные
// инструменты (core/tiers.js) убраны под «Скрытые» — туда же, где редкие; ядро — на виду
let weakHide = false;
export const setWeakHide = (on) => { weakHide = !!on; };
export const defaultOffTools = () => (weakHide ? [...new Set([...RARE_TOOLS, ...EXTRA_MODULES])] : RARE_TOOLS);
// В ленте и «Ещё» занятия не показываются совсем (слово автора 30.11.2026): глайдер и конвертер — отдельные инструменты, тренажёры и студия — не для занятия, тюнер — плавающая кнопка
export const SESSION_HIDE = ['glider', 'convert', 'ear', 'studio']; // тюнер — обычный инструмент в «Ещё» (слово автора 30.11.2026), не плавающая кнопка
export const groupIdOf = (m) => (m && (m.group || m.id)) || null;
// Включённые члены группы, главный — первым (остальные — в порядке модулей)
export function groupMembers(st, id) {
  const g = groupIdOf(typeof id === 'string' ? moduleById(id) : id);
  if (!g) return [];
  const list = modules.filter((m) => groupIdOf(m) === g && !m.tab && !m.inner && isOn(st, m.id));
  return list.sort((a, b) => (b.id === g) - (a.id === g));
}
// Представитель группы — тот, чья плитка показывается; остальные «растворены» в нём (если он выключен — первый из включённых)
export const repOf = (st, m) => groupMembers(st, m)[0] || m;
export const isAbsorbed = (st, m) => !!(m && m.group && m.group !== m.id) && groupMembers(st, m).length > 0 && repOf(st, m).id !== m.id;
// Название плитки: у группы из нескольких — общее («Тренажёр»), иначе имя модуля
export function toolLabel(st, m) {
  if (!m) return '';
  const g = groupIdOf(m);
  if (g && groupMembers(st, m).length > 1) { const k = 'group.' + g, v = t(k); if (v !== k) return v; }
  return moduleName(m);
}

// Порядок плиток в «Инструментах» по смыслу (слово автора 12.12.2026: сгруппировать): играть → звук и запись → ноты и знания.
// Только умолчание: пока человек не переставлял плитки сам (удержание), они идут так; остальные — в конец в порядке модулей.
export const TOOL_ORDER = ['metro', 'tuner', 'drone', 'piano', 'glider', 'theremin', 'timer', 'voice', 'looper', 'studio', 'audio', 'spectrum', 'convert', 'notes', 'notebook', 'show', 'theory', 'book', 'licks', 'bible', 'together'];
export const toolRank = (id) => { const i = TOOL_ORDER.indexOf(id); return i < 0 ? TOOL_ORDER.length : i; };
