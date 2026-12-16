// Лёгкое описание модуля «licks»: грузится при запуске — название, значок, цвет, размеры, переводы.
// Сам модуль (index.js) — по требованию, при первом открытии (src/modules/index.js, MODULE_SPEC.md).
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><path d="M3 7h18M3 11h18M3 15h18M3 19h18"/><circle cx="8" cy="11" r="1.6" style="fill:currentColor;stroke:none"/><circle cx="13" cy="15" r="1.6" style="fill:currentColor;stroke:none"/><circle cx="17" cy="7" r="1.6" style="fill:currentColor;stroke:none"/></svg>';

export default {
  id: 'licks',
  order: 55,
  name: { ru: ru.name, uz: uz.name, en: en.name },
  i18n: { ru, uz, en },
  icon: ICON,
  color: '#C77D3A',
  sizes: ['full', 'half', 'strip'],
  minSize: 'strip',
  inner: true, // не в «Инструментах» (слово автора 02.12.2026): упражнения — часть разогрева, открываются из него
};
