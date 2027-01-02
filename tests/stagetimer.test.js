import { describe, it, expect } from 'vitest';
import { swRead, swMs, swToggle, swAuto, swReset, swText, SW0, swOpen, SW_BACK } from '../src/core/stagetimer.js';

describe('секундомер сцены', () => {
  it('касание — пуск и пауза, время от отметки, а не от тиков', () => {
    let s = { ...SW0 };
    s = swToggle(s, 1000); expect(s.run).toBe(true);
    expect(swMs(s, 6000)).toBe(5000);
    s = swToggle(s, 6000); expect(s).toEqual({ run: false, at: 0, acc: 5000 });
    expect(swMs(s, 999999)).toBe(5000); // на паузе не идёт
    s = swToggle(s, 10000); expect(swMs(s, 12000)).toBe(7000); // продолжает с того же места
  });
  it('идёт через уход в фон и перерисовку: состояние из хранилища считает от Date.now()', () => {
    const s = swToggle({ ...SW0 }, 1000), back = swRead(JSON.stringify(s));
    expect(swMs(back, 1000 + 3600_000)).toBe(3600_000);
  });
  it('часы перевели назад — время не уходит в минус', () => {
    const s = { run: true, at: 5000, acc: 2000 };
    expect(swMs(s, 1000)).toBe(2000);
  });
  it('пуск при первой песне — только с нуля', () => {
    expect(swAuto({ ...SW0 }, 500)).toEqual({ run: true, at: 500, acc: 0 });
    const paused = { run: false, at: 0, acc: 4000 };
    expect(swAuto(paused, 500)).toBe(paused);
    const run = { run: true, at: 100, acc: 0 };
    expect(swAuto(run, 500)).toBe(run);
  });
  it('удержание — сброс в 0:00, стоит', () => {
    expect(swReset()).toEqual({ run: false, at: 0, acc: 0 });
  });
  it('испорченное хранилище — как ноль', () => {
    expect(swRead(null)).toEqual(SW0);
    expect(swRead('{bad')).toEqual(SW0);
    expect(swRead('"x"')).toEqual(SW0);
    expect(swRead(JSON.stringify({ run: true, at: -5, acc: 'z' }))).toEqual(SW0);
    expect(swRead(JSON.stringify({ run: false, acc: 1500 }))).toEqual({ run: false, at: 0, acc: 1500 });
  });
  it('текст: м:сс, за час — ч:мм:сс', () => {
    expect(swText(0)).toBe('0:00');
    expect(swText(65_400)).toBe('1:05');
    expect(swText(3599_999)).toBe('59:59');
    expect(swText(3600_000)).toBe('1:00:00');
    expect(swText(3725_000)).toBe('1:02:05');
    expect(swText(-10)).toBe('0:00');
  });
});

describe('swOpen — сцена открылась', () => {
  const now = 1e9;
  it('идёт сам с нуля', () => { expect(swOpen({ run: false, at: 0, acc: 0 }, 0, now)).toEqual({ run: true, at: now, acc: 0 }); });
  it('автозапуск выключен — стоит', () => { expect(swOpen({ run: false, at: 0, acc: 0 }, 0, now, false).run).toBe(false); });
  it('вернулись скоро — счёт и пауза прежние; давно — с нуля', () => {
    const r = { run: true, at: now - 5000, acc: 0 }, p = { run: false, at: 0, acc: 9000 };
    expect(swOpen(r, now - 1000, now)).toEqual(r); expect(swOpen(p, now - 1000, now)).toEqual(p);
    expect(swOpen(r, now - SW_BACK - 1, now)).toEqual({ run: true, at: now, acc: 0 });
  });
});
