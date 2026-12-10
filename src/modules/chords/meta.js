// Лёгкое описание модуля «chords»: тренажёр аккордов (слово автора 10.12.2026). Сам модуль (index.js) — по требованию.
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="M4 8.5h16M4 13.5h16M9.3 3.5v17M14.7 3.5v17"/><circle cx="12" cy="11" r="1.7" fill="currentColor"/><circle cx="17.2" cy="16" r="1.7" fill="currentColor"/></svg>';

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
