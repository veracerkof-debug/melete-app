// Лёгкое описание модуля «chords»: тренажёр аккордов (слово автора 10.12.2026). Сам модуль (index.js) — по требованию.
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><path d="M5 5v15M9 5v15M13 5v15M17 5v15M5 9h12M5 13h12M5 17h12" opacity=".5"/><path d="M5 5h12" stroke-width="2.4"/><circle cx="9" cy="15" r="1.6" fill="currentColor" stroke="none"/><circle cx="13" cy="11" r="1.6" fill="currentColor" stroke="none"/><circle cx="17" cy="7" r="1.6" fill="currentColor" stroke="none"/></svg>';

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
