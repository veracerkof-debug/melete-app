import { describe, it, expect } from 'vitest';
import { visibleTabs, hiddenTabs, editTabs, placeTab, tabToTools, DEFAULT_TABS } from '../src/core/settings.js';

globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ style: {} }) };
globalThis.navigator ??= { language: 'ru' };
const { modules, skippedModules, validate, loadModule } = await import('../src/modules/index.js');
const template = (await import('../docs/module-template/index.js')).default;

describe('реестр модулей', () => {
  it('встроенные модули подключены по порядку, без ошибок', () => {
    expect(skippedModules).toEqual([]);
    expect(modules.map((m) => m.id)).toEqual(['bible', 'together', 'metro', 'tuner', 'piano', 'glider', 'theremin', 'drone', 'looper', 'studio', 'theory', 'book', 'licks', 'ear', 'beat', 'chords', 'scales', 'timer', 'audio', 'show', 'notes', 'voice', 'vocal', 'convert', 'spectrum', 'notebook']);
    modules.forEach((m) => expect(m.i18n.ru.about, m.id).toBeTruthy());
  });
  it('при запуске — только описания; сам модуль догружается по требованию и совпадает с описанием', async () => {
    expect(modules.every((m) => !m.loaded)).toBe(true);
    for (const m of modules) {
      const color = m.color;
      m.color = '#123456'; // поле описания, изменённое ядром на ходу (палитра), загрузка не перетирает
      const full = await loadModule(m.id);
      expect(full, m.id).toBe(m);
      expect(validate(m), m.id).toBe(null);
      expect(m.loaded && typeof m.mount, m.id).toBe('function');
      expect(m.color).toBe('#123456');
      m.color = color;
    }
    expect(skippedModules).toEqual([]);
  }, 60_000); // все 16 модулей целиком — под общей нагрузкой тестов дольше 5 с
  it('шаблон модуля проходит проверку контракта', () => {
    expect(validate(template)).toBe(null);
  });
  it('ошибки в описании модуля находятся', () => {
    const ok = { ...template };
    expect(validate(null)).toMatch(/default export/);
    expect(validate({ ...ok, id: 'Мой' })).toMatch(/latin/);
    expect(validate({ ...ok, mount: null })).toMatch(/mount/);
    expect(validate({ ...ok, name: {} })).toMatch(/name/);
  });
});

describe('вкладки', () => {
  // 12.12.2026, слово автора: панель из пяти экранов, главная посередине; порядок фиксирован, прежние настройки вкладок не действуют
  const FIVE = ['settings', 'library', 'home', 'tools', 'train'];
  it('пять экранов в заданном порядке; календарь и Библия — не вкладки; старые настройки порядка и «убранных» не действуют', () => {
    expect(DEFAULT_TABS).toEqual(FIVE);
    expect(visibleTabs({}, [...FIVE, 'calendar', 'bible'])).toEqual(FIVE);
    expect(visibleTabs({ tabs: ['tools', 'home'], tabsOff: ['library'], tabMods: ['metro'] }, [...FIVE, 'metro'])).toEqual(FIVE);
    expect(visibleTabs({}, ['home', 'library', 'tools'])).toEqual(['library', 'home', 'tools']); // неполный список известных — порядок сохраняется
    expect(visibleTabs({}, [])).toEqual([undefined]);
    expect(hiddenTabs({}, [...FIVE, 'calendar', 'bible'])).toEqual([]);
  });
});
