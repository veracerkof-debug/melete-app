// Названия аккордов слогами (макет 13.12.2026, шторка «Аа» в «Материалах»): C D E ↔ До Ре Ми
import { describe, it, expect } from 'vitest';
import { solfChord, lyricsHTML } from '../src/music/lyrics.js';

describe('названия аккордов слогами', () => {
  it('буква → слог, знаки и вид аккорда остаются, бас тоже', () => {
    expect(solfChord('C')).toBe('До');
    expect(solfChord('Bbm7/F')).toBe('Си♭m7/Фа');
    expect(solfChord('F#dim')).toBe('Фа♯dim');
    expect(solfChord('Gsus4')).toBe('Сольsus4');
    expect(solfChord('Aadd9')).toBe('Ляadd9');
    expect(solfChord('H7')).toBe('Си7');
  });
  it('узбекский и английский — латиницей', () => {
    expect(solfChord('E♭m', 'uz')).toBe('Mi♭m');
    expect(solfChord('G', 'en')).toBe('Sol');
  });
  it('в тексте песни: со сдвигом и без, ступени не трогаются', () => {
    expect(lyricsHTML('C   Am\nслово', 0, null, { names: 'solf' })).toContain('<b class="chd">До</b>');
    expect(lyricsHTML('C   Am\nслово', 2, null, { names: 'solf' })).toContain('<b class="chd">Сиm</b>');
    expect(lyricsHTML('C   Am\nслово', 0, null)).toContain('<b class="chd">C</b>'); // по умолчанию — буквы
    const key = { pc: 0, minor: false, sharp: null, given: true };
    expect(lyricsHTML('C   G\nслово', 0, key, { view: 'degrees', names: 'solf' })).toContain('<b class="chd">I</b>');
  });
});
