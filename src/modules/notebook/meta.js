// Лёгкое описание модуля «notebook»: блокнот музыканта (версия 1, без нейросети). Сам модуль (index.js) — по требованию.
import ru from './i18n/ru.json';
import uz from './i18n/uz.json';
import en from './i18n/en.json';

export const ICON = '<svg viewBox="0 0 24 24"><path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M10 8.5h5.5M10 12h5.5M10 15.5h3"/></svg>';

export default {
  id: 'notebook',
  order: 101,
  tab: true, // своя вкладка внизу (самая левая, слово автора 12.12.2026), а не плитка «Инструментов»
  name: { ru: ru.name, uz: uz.name, en: en.name },
  i18n: { ru, uz, en },
  icon: ICON,
  color: '#B58A3C',
  sizes: ['full', 'half', 'quarter'],
  minSize: 'quarter',
  stats: false, // записи в блокноте — не игра: время не идёт в статистику занятий
  record: false, // своего звука нет — кнопки записи в окне не нужно
};
