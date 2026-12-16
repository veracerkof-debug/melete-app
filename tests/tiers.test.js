import { describe, it, expect } from 'vitest';
import { CORE_MODULES, EXTRA_MODULES, CORE_PAGES, tierOf, isCore, isExtra } from '../src/core/tiers.js';

globalThis.document ??= { documentElement: {}, addEventListener() {}, createElement: () => ({ style: {} }) };
globalThis.navigator ??= { language: 'ru' };
const { modules } = await import('../src/modules/index.js');

describe('тиры функций', () => {
  it('каждый встроенный модуль — ровно в одном списке (новый модуль без тира красит тест)', () => {
    modules.filter((m) => !m.local).forEach((m) => expect(['core', 'extra'], m.id).toContain(tierOf(m.id)));
    const both = CORE_MODULES.filter((id) => EXTRA_MODULES.includes(id));
    expect(both).toEqual([]);
  });
  it('в списках нет несуществующих модулей', () => {
    const ids = modules.map((m) => m.id);
    [...CORE_MODULES, ...EXTRA_MODULES].forEach((id) => expect(ids, id).toContain(id));
  });
  it('главные функции автора — в ядре', () => {
    ['audio', 'notes', 'theory', 'book', 'bible', 'metro', 'tuner'].forEach((id) => expect(isCore(id), id).toBe(true));
    CORE_PAGES.forEach((id) => expect(isCore(id), id).toBe(true));
  });
  it('пэды, пианино, терменвокс, студия — дополнительное', () => {
    ['drone', 'piano', 'theremin', 'studio', 'looper', 'glider'].forEach((id) => expect(isExtra(id), id).toBe(true));
  });
});
