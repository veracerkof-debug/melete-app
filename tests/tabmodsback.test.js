import { describe, it, expect } from 'vitest';
import { tabModsBack } from '../src/core/settings.js';

// Инструменты, сделанные вкладкой, — обратно в «Инструменты» один раз (14.12.2026: панель закреплена, «Сделать вкладкой» убрано)
describe('tabModsBack', () => {
  it('возвращает инструменты один раз и ставит метку', () => {
    const st = { tabMods: ['metro', 'tuner'], tabs: ['home'] };
    expect(tabModsBack(st)).toBe(true);
    expect(st.tabMods).toEqual([]);
    expect(st.tabs).toEqual(['home']); // остальное не трогается
    st.tabMods = ['piano']; // поставлено позже (старая копия, другое устройство) — второй раз не трогаем
    expect(tabModsBack(st)).toBe(false);
    expect(st.tabMods).toEqual(['piano']);
  });
  it('нечего возвращать — данные не считаются изменёнными', () => {
    const st = {};
    expect(tabModsBack(st)).toBe(false);
    expect(st.tabModsBack).toBe(true);
    expect('tabMods' in st).toBe(false);
  });
});
