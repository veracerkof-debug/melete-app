import { describe, it, expect } from 'vitest';
import { autoScale, uiScale, SCALE_MIN, SCALE_MAX, SCALE_STEP, layoutWidth, deskTier, deskAutoScale, DESK_SCALE_MAX } from '../src/core/settings.js';

describe('масштаб интерфейса', () => {
  it('умолчание — 105 % (слово автора 26.11.2026), совсем малые экраны — 90 %', () => {
    expect(autoScale(300)).toBe(0.9); expect(autoScale(390)).toBe(1.05); expect(autoScale(599)).toBe(1.05); expect(autoScale(800)).toBe(1.05);
    expect(uiScale({}, 390)).toBe(1.05); expect(uiScale({ uiScale: null }, 390)).toBe(1.05);
  });
  it('вручную от 70 до 140 % шагом 5 %; выбранное человеком авто не трогает', () => {
    expect(SCALE_MIN).toBe(0.7); expect(SCALE_MAX).toBe(1.4); expect(SCALE_STEP).toBe(0.05);
    expect(uiScale({ uiScale: 1.2 }, 390)).toBe(1.2); expect(uiScale({ uiScale: 0.7 }, 390)).toBe(0.7); expect(uiScale({ uiScale: 1.4 }, 390)).toBe(1.4);
    expect(uiScale({ uiScale: 0.5 }, 390)).toBe(1.05); expect(uiScale({ uiScale: 2 }, 390)).toBe(1.05); // вне диапазона — авто
  });
  it('на экране 390 точек раскладка шире: больше помещается', () => {
    expect(layoutWidth(390, 0.9)).toBe(433); expect(layoutWidth(390, 1)).toBe(390);
  });
  it('компьютер: ступени ширины раскладки, авто — крупнее только на очень больших экранах, предел 200 %', () => {
    expect(deskTier(700)).toBe('xs'); expect(deskTier(1000)).toBe('s'); expect(deskTier(1179)).toBe('s'); expect(deskTier(1280)).toBe('m'); expect(deskTier(1920)).toBe('l');
    expect(deskAutoScale(1440)).toBe(1); expect(deskAutoScale(1920)).toBe(1); expect(deskAutoScale(2560)).toBe(1.25); expect(deskAutoScale(3840)).toBe(1.5);
    expect(DESK_SCALE_MAX).toBe(2);
  });
});
