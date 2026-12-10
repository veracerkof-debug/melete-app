// Лёгкое описание модуля «scales»: тренажёр гамм (слово автора 10.12.2026). Сам модуль (index.js) — по требованию.
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><path d="M3 18h18M3 14h18M3 10h18M3 6h18"/><circle cx="7" cy="14" r="1.8" fill="currentColor"/><circle cx="12" cy="10" r="1.8" fill="currentColor"/><circle cx="17" cy="6" r="1.8" fill="currentColor"/></svg>';

export default {
  id: 'scales',
  order: 63,
  name: { ru: ru.name, uz: uz.name, en: en.name },
  i18n: { ru, uz, en },
  icon: ICON,
  color: '#BF5AF2',
  sizes: ['full', 'half', 'quarter'],
  minSize: 'quarter',
  session: false,
};
