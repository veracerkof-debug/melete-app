// Большой вид блоков (слово автора 29.11.2026): таблица «что на какой ступени» и ступень с учётом компьютера
import { describe, it, expect } from 'vitest';
import { tiersOf, has, featuresAt, effTier, rankOf, TIERS } from '../src/ui/bigview.js';
import { tierOf } from '../src/ui/layout.js';

describe('bigview: ступени', () => {
  it('на xs, s и m у блоков нет добавленных элементов', () => {
    for (const [scr, blocks] of Object.entries(tiersOf)) {
      for (const [id, o] of Object.entries(blocks)) {
        for (const k of Object.keys(o)) {
          expect(rankOf(o[k]), id + '.' + k).toBeGreaterThanOrEqual(rankOf('l'));
          for (const t of ['xs', 's', 'm']) expect(has(scr, id, k, t), id + '.' + k + ' ' + t).toBe(false);
        }
      }
    }
  });
  it('что есть на l — остаётся на xl', () => {
    for (const [scr, blocks] of Object.entries(tiersOf)) {
      for (const [id, o] of Object.entries(blocks)) {
        for (const k of Object.keys(o)) if (has(scr, id, k, 'l')) expect(has(scr, id, k, 'xl')).toBe(true);
        expect(featuresAt(scr, id, 'xl').length).toBeGreaterThanOrEqual(featuresAt(scr, id, 'l').length);
      }
    }
  });
  it('каждый блок сцены получает на xl больше, чем на m', () => {
    for (const id of ['main', 'seek', 'player', 'padfx', 'tempo', 'chips', 'keys', 'pads', 'bar']) {
      expect(featuresAt('stage', id, 'xl').length, id).toBeGreaterThan(featuresAt('stage', id, 'm').length);
    }
  });
  it('конкретные элементы: ручки пэда, петля, шаг 5', () => {
    expect(has('stage', 'padfx', 'sound', 'l')).toBe(true);
    expect(has('stage', 'padfx', 'hall', 'l')).toBe(false);
    expect(has('stage', 'padfx', 'hall', 'xl')).toBe(true);
    expect(has('stage', 'seek', 'loop', 'l')).toBe(true);
    expect(has('stage', 'tempo', 'step5', 'm')).toBe(false);
    expect(has('stage', 'nope', 'x', 'xl')).toBe(false);
  });
  it('компьютер: широкое окно поднимает m и l на шаг, xs и s не трогает', () => {
    const d = { desk: true, width: 1536, height: 1000 };
    expect(effTier('m', d)).toBe('l');
    expect(effTier('l', d)).toBe('xl');
    expect(effTier('xl', d)).toBe('xl');
    expect(effTier('s', d)).toBe('s');
    expect(effTier('xs', d)).toBe('xs');
    expect(effTier('m', { desk: true, width: 900, height: 1000 })).toBe('m');
    expect(effTier('m', { desk: true, width: 1536, height: 790 })).toBe('m'); // низкое окно: блоки и так тесны
    expect(effTier('m', { desk: false, width: 1536 })).toBe('m');
  });
  it('ступени размера блока', () => {
    expect(TIERS).toEqual(['xs', 's', 'm', 'l', 'xl']);
    expect([0.5, 0.8, 1, 1.25, 1.26, 1.6, 1.8, 2.2].map(tierOf)).toEqual(['xs', 's', 'm', 'm', 'l', 'l', 'xl', 'xl']);
  });
});
