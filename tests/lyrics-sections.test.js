import { describe, it, expect } from 'vitest';
import { secOf, lyricsHTML } from '../src/music/lyrics.js';

describe('разделы песни', () => {
  it('метка раздела и язык', () => {
    expect(secOf('[Куплет RU]')).toEqual({ text: 'Куплет RU', lang: 'ru' });
    expect(secOf('PRIPEV UZ')).toEqual({ text: 'PRIPEV UZ', lang: 'uz' });
    expect(secOf('[Chorus EN]').lang).toBe('en');
    expect(secOf('[Bridge]').lang).toBe('');
  });
  it('аккорды и обычный текст — не раздел', () => {
    expect(secOf('[Am]')).toBeNull();
    expect(secOf('[x2]')).toBeNull();
    expect(secOf('Sening Nomingdan')).toBeNull();
  });
  it('в разметке — цветная метка', () => {
    expect(lyricsHTML('[Куплет RU]\nhello', 0, null)).toContain('lsec l-ru');
  });
});
