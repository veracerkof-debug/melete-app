import { describe, it, expect } from 'vitest';
import { sigSettingsHTML, sigClick, sigChange } from '../src/core/screens/sigsettings.js';
import { sigOf } from '../src/core/pulse.js';

// «Сигнал без звука» в «Настройки → Звук» (разбор экранов 14.12.2026): тот же ключ device.metro.sig, что читает core/pulse.js
// (метроном и сцена), — меняется только место показа; фонарик и вибрация — только там, где они есть
const mkApp = (sig, caps = { vibrate: true, torch: true }) => {
  const app = { device: sig ? { metro: { sig } } : {}, saves: 0, pulse: { caps: () => caps } };
  app.saveDevice = () => { app.saves++; };
  return app;
};
const target = (attrs) => ({ closest: (sel) => (sel === '[data-sigc]' && attrs.sigc ? { dataset: attrs } : null) });

describe('сигнал без звука в настройках звука', () => {
  it('вспышка, фонарик и вибрация — переключатели; цвета — только при включённой вспышке', () => {
    const off = sigSettingsHTML(mkApp(null));
    expect(off).toContain('data-sigsw="flash"');
    expect(off).toContain('data-sigsw="torch"');
    expect(off).toContain('data-sigsw="vibe"');
    expect(off).not.toContain('data-sigc=');
    const on = sigSettingsHTML(mkApp({ flash: true }));
    expect(on).toContain('data-sigc="strong"');
    expect(on).toContain('data-sigc="other"');
  });
  it('нет фонарика и вибрации на устройстве — их строк нет', () => {
    const h = sigSettingsHTML(mkApp(null, { vibrate: false, torch: false }));
    expect(h).toContain('data-sigsw="flash"');
    expect(h).not.toContain('data-sigsw="torch"');
    expect(h).not.toContain('data-sigsw="vibe"');
  });
  it('переключатель пишет в device.metro.sig (тот же ключ, что у метронома и сцены) и сохраняет', () => {
    const app = mkApp(null);
    let re = 0;
    expect(sigChange(app, { target: { dataset: { sigsw: 'vibe' }, checked: true } }, () => re++)).toBe(true);
    expect(app.device.metro.sig.vibe).toBe(true);
    expect(sigOf(app.device).vibe).toBe(true);
    expect([app.saves, re]).toEqual([1, 1]);
    expect(sigChange(app, { target: { dataset: { sw: 'x' }, checked: true } }, () => re++)).toBe(false);
  });
  it('цвет сильной доли — касанием по кружку; прочие поля не теряются', () => {
    const app = mkApp({ flash: true, torch: true });
    expect(sigClick(app, target({ sigc: 'strong', col: '#567198' }), () => {})).toBe(true);
    expect(app.device.metro.sig).toMatchObject({ flash: true, torch: true, strong: '#567198' });
    expect(sigClick(app, target({}), () => {})).toBe(false);
  });
});
