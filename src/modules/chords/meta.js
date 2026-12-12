// Лёгкое описание модуля «chords»: тренажёр аккордов (слово автора 10.12.2026). Сам модуль (index.js) — по требованию.
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><path d="M4.5 5v15.5M7.5 5v15.5M10.5 5v15.5M13.5 5v15.5M16.5 5v15.5M19.5 5v15.5M4.5 9h15M4.5 13h15M4.5 17h15M4.5 20.5h15" opacity=".55"/><path d="M4.5 5h15" stroke-width="3"/><circle cx="7.5" cy="15" r="1.7" fill="currentColor" stroke="none"/><circle cx="10.5" cy="11" r="1.7" fill="currentColor" stroke="none"/><circle cx="16.5" cy="7" r="1.7" fill="currentColor" stroke="none"/><circle cx="13.5" cy="2.4" r="1.1"/><circle cx="19.5" cy="2.4" r="1.1"/><path d="M3.6 1.5l1.8 1.8M5.4 1.5L3.6 3.3"/></svg>';

export default {
  id: 'chords',
  order: 62,
  name: { ru: ru.name, uz: uz.name, en: en.name },
  i18n: { ru, uz, en },
  icon: ICON,
  color: '#FF9F0A',
  sizes: ['full', 'half', 'quarter'],
  minSize: 'quarter',
  session: false, // свой экран занятия: уроки, микрофон и метроном (как у слуха и ритма)
};
