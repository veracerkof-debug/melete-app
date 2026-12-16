import { describe, it, expect } from 'vitest';
import { warmEligible } from '../src/core/screens/warmup.js';

// 12.12.2026, слово автора: «разогрев только при занятии, никак не при песне»
describe('разогрев и песня', () => {
  const day = new Date(); const wd = (day.getDay() + 6) % 7;
  const st = { warmUp: true, plan: { slots: [{ id: 'x', days: [wd], from: '00:00', to: '23:59', title: '' }], off: [], once: {} } };
  it('при песне разогрев не предлагается, при свободной практике — предлагается', () => {
    expect(warmEligible(st, 'song')).toBe(false);
    expect(warmEligible(st, 'free')).toBe(true);
  });
});
