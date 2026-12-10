// Что открывается при первом входе в песню (слово автора 05.12.2026): запись → медиатека, текст/аккорды → ноты, только темп → метроном
import { describe, it, expect } from 'vitest';
import { songStart } from '../src/core/workspace.js';

describe('songStart', () => {
  it('авто: текст — приоритетный; нет текста — запись; нет ничего — всё равно текст', () => {
    expect(songStart('auto', { media: true, text: true, bpm: true }).panes[0]).toBe('notes');
    expect(songStart('auto', { text: true, bpm: true }).panes[0]).toBe('notes');
    expect(songStart('auto', { tabs: true }).panes[0]).toBe('notes');
    expect(songStart('auto', { media: true }).panes[0]).toBe('audio');
    expect(songStart('auto', { bpm: true }).panes[0]).toBe('notes');
    expect(songStart(undefined, {}).panes[0]).toBe('notes');
  });
  it('одно окно на весь экран, без метронома «на всякий случай», остальные инструменты — в ленте', () => {
    const r = songStart('auto', { text: true, bpm: true });
    expect(r.layout).toBe('F');
    expect(r.panes[0]).toBe('notes');
    expect(r.panes.filter((x) => x === 'notes').length).toBe(1);
    expect(r.panes).toContain('metro');
  });
  it('«ноты и метроном» — как раньше, двумя окнами', () => {
    expect(songStart('both', { media: true })).toBeNull();
  });
  it('свой выбор человека важнее материалов', () => {
    expect(songStart('metro', { media: true, text: true }).panes[0]).toBe('metro');
    expect(songStart('notes', { media: true }).panes[0]).toBe('notes');
    expect(songStart('audio', { text: true }).panes[0]).toBe('audio');
    expect(songStart('чушь', { bpm: true }).panes[0]).toBe('notes'); // неизвестный режим — как «авто»
  });
});
