import { describe, it, expect } from 'vitest';
import { songMaterials } from '../src/core/materials.js';

const app = (files, projects = []) => ({
  files: { list: (k) => files.filter((f) => f.k === k) },
  store: { state: { projects } },
});

describe('материалы песни — один список', () => {
  it('пустая песня — пустой список; нет песни — тоже', () => {
    expect(songMaterials(app([]), { id: 's1', notes: '' })).toEqual([]);
    expect(songMaterials(app([]), null)).toEqual([]);
  });
  it('текст, табы, MIDI, проект студии — каждый в своём инструменте; аудио и видео — не материалы', () => {
    const files = [
      { k: 'tab', id: 'f1', name: 'Ноты.pdf', songs: ['s1'] },
      { k: 'tab', id: 'f2', name: 'Чужая.pdf', songs: ['s2'] },
      { k: 'midi', id: 'f3', name: 'Бас.mid', type: 'audio/midi', songs: ['s1'] },
      { k: 'audio', id: 'f4', name: 'Оригинал.mp3', blob: {}, songs: ['s1'] },
      { k: 'audio', id: 'f5', name: 'Без файла', songs: ['s1'] },
      { k: 'audio', id: 'f6', name: 'Дорожка', blob: {}, stem: true, songs: ['s1'] },
    ];
    const m = songMaterials(app(files, [{ id: 'p1', name: 'Аранжировка', songId: 's1' }, { id: 'p2', songId: 'x' }]), { id: 's1', notes: 'КУПЛЕТ\nAm F\n\nПРИПЕВ\nC G' });
    expect(m.map((x) => [x.kind, x.tool])).toEqual([['text', 'notes'], ['tab', 'notes'], ['midi', 'notes'], ['proj', 'studio']]);
    expect(m[0].parts).toBe(2);
    expect(m[1].patch).toEqual({ sec: 'tabs', lastTab: 'f1' });
    expect(m[2].patch).toEqual({ sec: 'midi', lastTab: 'f3' });
    expect(m[3].name).toBe('Аранжировка');
  });
  it('сбой чтения файлов не ломает список', () => {
    const bad = { files: { list: () => { throw new Error('x'); } }, store: { state: {} } };
    expect(songMaterials(bad, { id: 's1', notes: 'x' }).length).toBe(1);
  });
});

import { songMedia } from '../src/core/materials.js';
describe('аудио и видео песни — отдельно', () => {
  it('записи медиатеки песни: без дорожек, без записей без файла, без чужих', () => {
    const files = [
      { k: 'audio', id: 'a', name: 'Оригинал', blob: {}, songs: ['s1'] },
      { k: 'audio', id: 'b', name: 'Чужая', blob: {}, songs: ['s2'] },
      { k: 'audio', id: 'c', name: 'Дорожка', blob: {}, stem: true, songs: ['s1'] },
      { k: 'audio', id: 'd', name: 'Без файла', songs: ['s1'] },
    ];
    expect(songMedia(app(files), { id: 's1' }).map((r) => r.id)).toEqual(['a']);
  });
});
