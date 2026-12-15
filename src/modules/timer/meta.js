// Лёгкое описание модуля «timer»: грузится при запуске — название, значок, цвет, размеры, переводы.
// Сам модуль (index.js) — по требованию, при первом открытии (src/modules/index.js, MODULE_SPEC.md).
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';
import el from './i18n/el.json';

export const ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M10 3h4"/></svg>';

export default {
  id: 'timer',
  order: 70,
  name: { ru: ru.name, uz: uz.name, en: en.name, el: el.name },
  i18n: { ru, uz, en, el },
  icon: ICON,
  color: '#A75750',
  sizes: ['full', 'half', 'quarter', 'strip'],
  inner: true, // не в «Инструментах»: кнопка у профиля на главной, в сессии — удержание времени (слово автора 06.11.2026)
  session: false, // в сессии помодоро — значок в заголовке и шторка
  // ⚙ в шапке окна (разбор экранов 14.12.2026): gear — своя кнопка настроек, её нажимает ⚙; gearHide — что в окне прятать (дубль ⚙)
  gear: '[data-x="psettings"]',
  gearHide: '[data-x="psettings"]',
};
