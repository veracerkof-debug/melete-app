import { describe, it, expect } from 'vitest';
import { secStyleOf, setSecStyle, resetSecStyle, onColor } from '../src/core/secstyle.js';

const mk = () => { const app = { store: { state: { settings: {} }, save() { this.n = (this.n || 0) + 1; } } }; return app; };
describe('вид меток разделов песни', () => {
  it('умолчание: плашка, капс, цвета темы', () => {
    expect(secStyleOf({})).toEqual({ shape: 'tag', caps: true, colors: {} });
  });
  it('мусор отбрасывается', () => {
    expect(secStyleOf({ secStyle: { shape: 'x', caps: false, colors: { ru: 'red', en: '#ABCDEF', zz: '#000000' } } })).toEqual({ shape: 'tag', caps: false, colors: { en: '#abcdef' } });
  });
  it('set/reset: сохраняет, null сбрасывает цвет', () => {
    const app = mk();
    setSecStyle(app, { shape: 'outline', colors: { ru: '#112233' } });
    expect(app.store.state.settings.secStyle).toEqual({ shape: 'outline', caps: true, colors: { ru: '#112233' } });
    setSecStyle(app, { caps: false, colors: { ru: null, uz: '#445566' } });
    expect(app.store.state.settings.secStyle).toEqual({ shape: 'outline', caps: false, colors: { uz: '#445566' } });
    resetSecStyle(app);
    expect(app.store.state.settings.secStyle).toBeUndefined();
    expect(app.store.n).toBe(3);
  });
  it('текст на заливке читается', () => {
    expect(onColor('#ffff00')).toBe('#111111');
    expect(onColor('#000080')).toBe('#ffffff');
  });
});
